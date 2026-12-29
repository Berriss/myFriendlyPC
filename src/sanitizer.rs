use crate::models::{AuditExample, AuditReport, CardRecord, Edition};
use anyhow::{Context, Result};
use regex::Regex;
use serde::Deserialize;
use std::collections::{BTreeSet, HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::OnceLock;

#[derive(Debug, Clone, Copy, Default)]
pub struct SanitizeFlags {
    pub had_comma: bool,
    pub had_html: bool,
    pub had_crlf: bool,
    pub had_quotes: bool,
    pub had_spacing_fix: bool,
    pub had_typo_fix: bool,
}

/// Parse an RFC-4180 CSV document into header + rows of field maps.
/// Properly preserves commas, quotes (`""`), and newlines inside quoted cells.
pub fn parse_rfc4180_csv(input: &str) -> Vec<HashMap<String, String>> {
    let mut records: Vec<Vec<String>> = Vec::new();
    let mut current_row: Vec<String> = Vec::new();
    let mut current_field = String::new();
    let mut in_quotes = false;
    let mut chars = input.chars().peekable();

    while let Some(ch) = chars.next() {
        if in_quotes {
            if ch == '"' {
                if matches!(chars.peek(), Some('"')) {
                    chars.next();
                    current_field.push('"');
                } else {
                    in_quotes = false;
                }
            } else {
                current_field.push(ch);
            }
        } else {
            match ch {
                '"' if current_field.is_empty() => {
                    in_quotes = true;
                }
                ',' => {
                    current_row.push(std::mem::take(&mut current_field));
                }
                '\r' => {
                    if matches!(chars.peek(), Some('\n')) {
                        chars.next();
                    }
                    current_row.push(std::mem::take(&mut current_field));
                    if !(current_row.len() == 1 && current_row[0].is_empty()) {
                        records.push(std::mem::take(&mut current_row));
                    } else {
                        current_row.clear();
                    }
                }
                '\n' => {
                    current_row.push(std::mem::take(&mut current_field));
                    if !(current_row.len() == 1 && current_row[0].is_empty()) {
                        records.push(std::mem::take(&mut current_row));
                    } else {
                        current_row.clear();
                    }
                }
                other => current_field.push(other),
            }
        }
    }

    if !current_field.is_empty() || !current_row.is_empty() {
        current_row.push(current_field);
        if !(current_row.len() == 1 && current_row[0].is_empty()) {
            records.push(current_row);
        }
    }

    if records.is_empty() {
        return Vec::new();
    }

    let headers = records[0].clone();
    let mut out = Vec::with_capacity(records.len().saturating_sub(1));
    for row in records.into_iter().skip(1) {
        let mut map = HashMap::with_capacity(headers.len());
        for (idx, h) in headers.iter().enumerate() {
            let val = row.get(idx).cloned().unwrap_or_default();
            map.insert(h.clone(), val);
        }
        out.push(map);
    }
    out
}

fn strip_unmatched_gt(input: &str) -> String {
    let mut out_lines = Vec::new();
    for line in input.split('\n') {
        let mut line_out = String::with_capacity(line.len());
        let mut in_angle = false;
        let mut prev_alnum = false;
        for ch in line.chars() {
            match ch {
                '<' => {
                    in_angle = true;
                    line_out.push('<');
                    prev_alnum = false;
                }
                '>' => {
                    if in_angle {
                        in_angle = false;
                        line_out.push('>');
                        prev_alnum = false;
                    } else if prev_alnum {
                        // Drop stray unmatched trailing `>` attached to a word/quote, leaving `<Name>` intact
                        prev_alnum = false;
                    } else {
                        line_out.push('>');
                        prev_alnum = false;
                    }
                }
                other => {
                    line_out.push(other);
                    prev_alnum = other.is_ascii_alphanumeric();
                }
            }
        }
        out_lines.push(line_out);
    }
    out_lines.join("\n")
}

/// Sanitize card effect / rule text: strip real HTML tags (preserving card references
/// in `<...>`), decode entities, fix TCGCSV C->N corruptions & unbalanced delimiters,
/// and repair spacing/concatenation bugs.
pub fn sanitize_effect_text(raw: &str) -> (String, SanitizeFlags) {
    static RE_BR: OnceLock<Regex> = OnceLock::new();
    static RE_P_CLOSE: OnceLock<Regex> = OnceLock::new();
    static RE_P_OPEN: OnceLock<Regex> = OnceLock::new();
    static RE_HTML_TAGS: OnceLock<Regex> = OnceLock::new();
    static RE_MALLIOPE_SPLIT: OnceLock<Regex> = OnceLock::new();
    static RE_PLUS_SPACE: OnceLock<Regex> = OnceLock::new();
    static RE_TYPO_PAIR_OR: OnceLock<Regex> = OnceLock::new();
    static RE_TYPO_QUOTE_GT: OnceLock<Regex> = OnceLock::new();
    static RE_TYPO_PAREN_GT: OnceLock<Regex> = OnceLock::new();
    static RE_TYPO_BRACKET_OPEN: OnceLock<Regex> = OnceLock::new();
    static RE_LIMITED: OnceLock<Regex> = OnceLock::new();
    static RE_GIFT_SPACE: OnceLock<Regex> = OnceLock::new();
    static RE_COLON_SPACE: OnceLock<Regex> = OnceLock::new();
    static RE_BRACKET_SPACE: OnceLock<Regex> = OnceLock::new();
    static RE_ARTS_NEWLINE: OnceLock<Regex> = OnceLock::new();
    static RE_WS: OnceLock<Regex> = OnceLock::new();

    if raw.is_empty() {
        return (String::new(), SanitizeFlags::default());
    }

    let re_br = RE_BR.get_or_init(|| Regex::new(r"(?i)<br\s*/?>").expect("valid regex"));
    let re_p_close = RE_P_CLOSE.get_or_init(|| Regex::new(r"(?i)</p\s*>").expect("valid regex"));
    let re_p_open = RE_P_OPEN.get_or_init(|| Regex::new(r"(?i)<p(?:\s+[^>]*)?>").expect("valid regex"));
    let re_html_tags = RE_HTML_TAGS.get_or_init(|| {
        Regex::new(r"(?i)</?(?:a|b|i|u|em|strong|span|div|ul|ol|li|hr|sup|sub|font|img|h[1-6])(?:\s+[^>]*)?\s*/?>")
            .expect("valid regex")
    });
    let re_malliope_split = RE_MALLIOPE_SPLIT
        .get_or_init(|| Regex::new(r"return\s+2\s+holomem\s+with\s+\[1N\]").expect("valid regex"));
    let re_plus_space =
        RE_PLUS_SPACE.get_or_init(|| Regex::new(r"\[([WGRBPY])\s+\+(\d+)\]").expect("valid regex"));
    let re_typo_pair_or = RE_TYPO_PAIR_OR
        .get_or_init(|| Regex::new(r"<([^<>()]+)\)\s+or\s+\(([^<>()]+)>").expect("valid regex"));
    let re_typo_quote_gt = RE_TYPO_QUOTE_GT
        .get_or_init(|| Regex::new(r#""([A-Za-z0-9][A-Za-z0-9 '\-\.!~&]+)>"#).expect("valid regex"));
    let re_typo_paren_gt = RE_TYPO_PAREN_GT
        .get_or_init(|| Regex::new(r"\(([A-Za-z0-9][A-Za-z0-9 '\-\.!~&]+)>").expect("valid regex"));
    let re_typo_bracket_open = RE_TYPO_BRACKET_OPEN
        .get_or_init(|| Regex::new(r"(^|\s)\]([A-Za-z0-9][^\[\]]*\])").expect("valid regex"));
    let re_limited =
        RE_LIMITED.get_or_init(|| Regex::new(r"\bLIMITED(Usable|You|This|Only|1)").expect("valid regex"));
    let re_gift_space = RE_GIFT_SPACE
        .get_or_init(|| Regex::new(r#"("(?:Gift|Bloom Effect|Collab Effect)")([A-Za-z])"#).expect("valid regex"));
    let re_colon_space =
        RE_COLON_SPACE.get_or_init(|| Regex::new(r"([a-z0-9]):([A-Z])").expect("valid regex"));
    let re_bracket_space =
        RE_BRACKET_SPACE.get_or_init(|| Regex::new(r"\]([A-Za-z])").expect("valid regex"));
    let re_arts_newline =
        RE_ARTS_NEWLINE.get_or_init(|| Regex::new(r"(?m)^(\[[WGRBPYN]+\])\n([A-Za-z])").expect("valid regex"));
    let re_ws = RE_WS.get_or_init(|| Regex::new(r"[ \t]+").expect("valid regex"));

    let mut flags = SanitizeFlags {
        had_comma: raw.contains(','),
        had_quotes: raw.contains('"'),
        had_crlf: raw.contains('\r'),
        had_html: re_br.is_match(raw)
            || re_p_close.is_match(raw)
            || re_p_open.is_match(raw)
            || re_html_tags.is_match(raw)
            || raw.contains("&amp;")
            || raw.contains("&quot;")
            || raw.contains("&#")
            || raw.contains("&lt;")
            || raw.contains("&gt;")
            || raw.contains("&nbsp;"),
        ..Default::default()
    };

    let normalized_nl = raw.replace("\r\n", "\n").replace('\r', "\n");
    let step1 = re_br.replace_all(&normalized_nl, "\n");
    let step2 = re_p_close.replace_all(&step1, "\n");
    let step3 = re_p_open.replace_all(&step2, "");
    let step4 = re_html_tags.replace_all(&step3, "");
    let unescaped = decode_html_entities(&step4);

    // Fix known TCGCSV C->N corruptions & malformed upstream tokens
    let fixed_upstream = unescaped
        .replace("Nenter Position", "Center Position")
        .replace("Nollab Position", "Collab Position")
        .replace("[Nolorless]", "[Colorless]")
        .replace("#Shirakami's Nharacter", "#Shirakami's Character")
        .replace("Mori Nalliope", "Mori Calliope")
        .replace(
            "[Center PositionCollab Position Only]",
            "[Center Position·Collab Position Only]",
        )
        .replace("[#IDGen 3]", "[#ID Gen 3]")
        .replace("[+R50]", "[R+50]")
        .replace("(Mori Calliop)e", "<Mori Calliope>");
    let fixed_upstream = re_malliope_split.replace_all(&fixed_upstream, "return 2 holomem with [#EN]");
    let fixed_upstream = re_plus_space.replace_all(&fixed_upstream, "[$1+$2]");

    // Repair unbalanced delimiter typos without removing valid `<Name>` card references
    let typo0 = re_typo_pair_or.replace_all(&fixed_upstream, "<$1> or <$2>");
    let typo1 = re_typo_quote_gt.replace_all(&typo0, r#""$1""#);
    let typo2 = re_typo_paren_gt.replace_all(&typo1, "<$1>");
    let typo3 = re_typo_bracket_open.replace_all(&typo2, "$1[$2");
    let typo4 = strip_unmatched_gt(&typo3);
    if typo4 != unescaped {
        flags.had_typo_fix = true;
    }

    let sp1 = re_limited.replace_all(&typo4, "LIMITED: $1");
    let sp2 = re_gift_space.replace_all(&sp1, "$1 $2");
    let sp3 = re_colon_space.replace_all(&sp2, "$1: $2");
    let sp4 = re_bracket_space.replace_all(&sp3, "] $1");
    if sp4.as_ref() != typo4.as_str() {
        flags.had_spacing_fix = true;
    }

    let cleaned_lines = sp4
        .split('\n')
        .map(|line| re_ws.replace_all(line, " ").trim().to_string())
        .filter(|line| !line.is_empty() && line != "wned).")
        .collect::<Vec<_>>()
        .join("\n");
    let cleaned = re_arts_newline.replace_all(&cleaned_lines, "$1 $2").into_owned();
    if cleaned != cleaned_lines {
        flags.had_spacing_fix = true;
    }

    (cleaned, flags)
}

fn decode_html_entities(s: &str) -> String {
    s.replace("&amp;", "&")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&#x27;", "'")
        .replace("&apos;", "'")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&nbsp;", " ")
}

fn rarity_to_code(raw: &str, name: &str) -> (String, String) {
    let trimmed = raw.trim();
    if !trimmed.is_empty() {
        let code = match trimmed.to_lowercase().as_str() {
            "common" => "C",
            "uncommon" => "U",
            "rare" => "R",
            "double rare" => "RR",
            "super rare" => "SR",
            "ultra rare" => "UR",
            "secret rare" => "SEC",
            "holomem rare" => "HR",
            "oshi common" => "OC",
            "oshi super rare" => "OSR",
            "oshi ultra rare" => "OUR",
            "special" => "S",
            "special yell" => "SY",
            "promo" => "P",
            _ => trimmed,
        };
        return (code.to_string(), trimmed.to_string());
    }
    static RE_PARENS: OnceLock<Regex> = OnceLock::new();
    let re = RE_PARENS.get_or_init(|| {
        Regex::new(r"\((OUR|OSR|SEC|SSR|UR|SR|RR|OC|SY|HR|R|U|C|S|P)\)").expect("valid regex")
    });
    if let Some(cap) = re.captures(name) {
        let code = cap[1].to_string();
        return (code.clone(), code);
    }
    (String::new(), String::new())
}

const COLOR_ORDER: [&str; 6] = ["White", "Green", "Red", "Blue", "Purple", "Yellow"];

const CARD_NUMBER_COLOR_RANGES: [(&str, u32, u32, &str); 18] = [
    ("hBP06-", 1, 2, "White"),
    ("hBP06-", 3, 3, "Green"),
    ("hBP06-", 4, 5, "Red"),
    ("hBP06-", 6, 6, "Blue"),
    ("hBP06-", 7, 7, "Purple"),
    ("hBP06-", 8, 8, "Yellow"),
    ("hBP06-", 9, 21, "White"),
    ("hBP06-", 22, 33, "Green"),
    ("hBP06-", 34, 47, "Red"),
    ("hBP06-", 48, 60, "Blue"),
    ("hBP06-", 61, 71, "Purple"),
    ("hBP06-", 72, 83, "Yellow"),
    ("hBP06-", 84, 84, "Colorless"),
    ("hSD10-", 1, 6, "Green"),
    ("hSD10-", 7, 9, "Purple"),
    ("hSD10-", 10, 10, "Colorless"),
    ("hSD11-", 1, 6, "Yellow"),
    ("hSD11-", 7, 9, "Blue"),
];

fn color_order_index(color: &str) -> usize {
    COLOR_ORDER
        .iter()
        .position(|&c| c == color)
        .unwrap_or(99)
}

fn is_hbp06_buzz_card_number(card_number: &str) -> bool {
    matches!(
        card_number.trim(),
        "hBP06-013" | "hBP06-026" | "hBP06-052" | "hBP06-065" | "hBP06-076"
    )
}

pub fn lookup_card_number_color_override(card_number: &str) -> Option<&'static str> {
    let trimmed = card_number.trim();
    for (prefix, lo, hi, color) in CARD_NUMBER_COLOR_RANGES {
        if let Some(rest) = trimmed.strip_prefix(prefix) {
            if !rest.is_empty() && rest.bytes().all(|b| b.is_ascii_digit()) {
                if let Ok(num) = rest.parse::<u32>() {
                    if (lo..=hi).contains(&num) {
                        return Some(color);
                    }
                }
            }
        }
    }
    None
}

/// Verified Bloom Level lookup for Ayakashi Vermilion (`hBP06`, `hSD10`, `hSD11`)
/// cards where TCGCSV omitted the `BloomLevel` field.
pub fn lookup_card_number_bloom_override(card_number: &str) -> Option<&'static str> {
    match card_number.trim() {
        "hBP06-009" | "hBP06-010" | "hBP06-015" | "hBP06-016" | "hBP06-022" | "hBP06-023"
        | "hBP06-028" | "hBP06-034" | "hBP06-035" | "hBP06-040" | "hBP06-041" | "hBP06-048"
        | "hBP06-049" | "hBP06-057" | "hBP06-061" | "hBP06-062" | "hBP06-067" | "hBP06-072"
        | "hBP06-073" | "hBP06-078" | "hSD10-002" | "hSD10-007" | "hSD11-002" | "hSD11-007" => {
            Some("Debut")
        }
        "hBP06-011" | "hBP06-012" | "hBP06-013" | "hBP06-017" | "hBP06-018" | "hBP06-019"
        | "hBP06-024" | "hBP06-025" | "hBP06-026" | "hBP06-029" | "hBP06-030" | "hBP06-032"
        | "hBP06-033" | "hBP06-036" | "hBP06-037" | "hBP06-038" | "hBP06-042" | "hBP06-043"
        | "hBP06-044" | "hBP06-050" | "hBP06-051" | "hBP06-052" | "hBP06-058" | "hBP06-059"
        | "hBP06-063" | "hBP06-064" | "hBP06-065" | "hBP06-068" | "hBP06-069" | "hBP06-074"
        | "hBP06-075" | "hBP06-076" | "hBP06-079" | "hBP06-080" | "hBP06-083" | "hSD10-003"
        | "hSD10-004" | "hSD10-005" | "hSD10-008" | "hSD11-003" | "hSD11-004" | "hSD11-005"
        | "hSD11-008" => Some("1st"),
        "hBP06-014" | "hBP06-020" | "hBP06-021" | "hBP06-027" | "hBP06-031" | "hBP06-039"
        | "hBP06-045" | "hBP06-046" | "hBP06-047" | "hBP06-053" | "hBP06-054" | "hBP06-055"
        | "hBP06-056" | "hBP06-060" | "hBP06-066" | "hBP06-070" | "hBP06-071" | "hBP06-077"
        | "hBP06-081" | "hBP06-082" | "hSD10-006" | "hSD10-009" | "hSD11-006" | "hSD11-009" => {
            Some("2nd")
        }
        "hBP06-084" | "hSD10-010" => Some("Spot"),
        _ => None,
    }
}

pub fn canonicalize_color_value(raw: &str) -> String {
    let mut tokens: Vec<String> = Vec::new();
    for part in raw.split([';', '/']) {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        let norm = if trimmed.eq_ignore_ascii_case("neutral")
            || trimmed.eq_ignore_ascii_case("colorless")
        {
            "Colorless".to_string()
        } else {
            capitalize_first(trimmed)
        };
        if !tokens.contains(&norm) {
            tokens.push(norm);
        }
    }
    if tokens.is_empty() {
        return String::new();
    }
    if tokens.len() > 1 {
        tokens.retain(|t| t != "Colorless");
    }
    tokens.sort_by_key(|t| color_order_index(t));
    tokens.join(" / ")
}

fn extract_arts_colors(arts1: &str, arts2: &str) -> Vec<&'static str> {
    static RE_ARTS_BRACKET: OnceLock<Regex> = OnceLock::new();
    let re = RE_ARTS_BRACKET.get_or_init(|| Regex::new(r"\[([WGRBPYN]+)\]").expect("valid regex"));
    let combined = format!("{arts1} {arts2}");
    let mut found: Vec<&'static str> = Vec::new();
    for cap in re.captures_iter(&combined) {
        for ch in cap[1].chars() {
            let c = match ch {
                'W' => Some("White"),
                'G' => Some("Green"),
                'R' => Some("Red"),
                'B' => Some("Blue"),
                'P' => Some("Purple"),
                'Y' => Some("Yellow"),
                _ => None,
            };
            if let Some(color_name) = c {
                if !found.contains(&color_name) {
                    found.push(color_name);
                }
            }
        }
    }
    found.sort_by_key(|&c| color_order_index(c));
    found
}

fn contains_word_ascii_ci(haystack: &str, word_lower: &str) -> bool {
    let lower = haystack.to_lowercase();
    for (idx, _) in lower.match_indices(word_lower) {
        let before_ok = idx == 0
            || !lower[..idx]
                .chars()
                .next_back()
                .is_some_and(|c| c.is_ascii_alphanumeric());
        let after_idx = idx + word_lower.len();
        let after_ok = after_idx >= lower.len()
            || !lower[after_idx..]
                .chars()
                .next()
                .is_some_and(|c| c.is_ascii_alphanumeric());
        if before_ok && after_ok {
            return true;
        }
    }
    false
}

fn normalize_card_type(
    raw: Option<&str>,
    rarity_name: &str,
    card_number: &str,
    ext_map: &HashMap<String, String>,
    name: &str,
    item_category: &str,
) -> (String, bool) {
    if item_category == "sealed" {
        return ("Sealed".to_string(), false);
    }
    let val = raw.map(str::trim).unwrap_or("");
    if is_hbp06_buzz_card_number(card_number) {
        return ("Buzz Holomem".to_string(), val.is_empty());
    }
    if !val.is_empty() {
        let normalized = match val.to_lowercase().as_str() {
            "oshi holomem" => "Oshi Holomem",
            "buzz holomem" => "Buzz Holomem",
            "holomem" => "Holomem",
            "support" => "Support",
            "cheer" => "Cheer",
            _ => val,
        };
        return (normalized.to_string(), false);
    }

    let r_low = rarity_name.to_lowercase();
    if r_low.contains("oshi")
        || ext_map.contains_key("Life")
        || ext_map.contains_key("Oshi Skill")
        || card_number.starts_with("hYS")
    {
        return ("Oshi Holomem".to_string(), true);
    }
    if card_number.starts_with("hY") || name.to_lowercase().contains("cheer") {
        return ("Cheer".to_string(), true);
    }
    if ext_map
        .get("Special Rules")
        .map(|s| s.to_lowercase().contains("you get life-2"))
        .unwrap_or(false)
    {
        return ("Buzz Holomem".to_string(), true);
    }
    if ext_map.contains_key("HP")
        || ext_map.contains_key("Arts 1")
        || ext_map.contains_key("BloomLevel")
    {
        return ("Holomem".to_string(), true);
    }
    ("Support".to_string(), true)
}

fn normalize_color(
    raw: Option<&str>,
    card_type: &str,
    arts1: &str,
    arts2: &str,
    name: &str,
    item_category: &str,
    card_number: &str,
) -> (String, bool) {
    if item_category == "sealed" {
        return (String::new(), false);
    }
    let val = raw.map(str::trim).unwrap_or("");
    if card_type != "Support" {
        if let Some(override_color) = lookup_card_number_color_override(card_number) {
            if val.is_empty() {
                return (override_color.to_string(), true);
            }
        }
    }
    if !val.is_empty() {
        return (canonicalize_color_value(val), false);
    }

    if card_type == "Support" {
        return ("Colorless".to_string(), true);
    }

    let found = extract_arts_colors(arts1, arts2);
    if !found.is_empty() {
        return (found.join(" / "), true);
    }

    if card_type == "Cheer" {
        for color_name in COLOR_ORDER {
            if contains_word_ascii_ci(name, &color_name.to_lowercase()) {
                return (color_name.to_string(), true);
            }
        }
    }

    ("Colorless".to_string(), true)
}

fn lookup_oshi_stage_skill_override(card_number: &str) -> Option<&'static str> {
    match card_number.trim() {
        "hEB01-001" => Some("Seaside Venus\nAt the end of your turn, if your center holomem and collab holomem are <Tokino Sora>, put the top card of your deck as holo Power. Additionally, if you have a 2nd holomem on your stage, draw 1 card."),
        "hEB01-002" => Some("Return of the Seductress\nAt the beginning of your performance phase, if you have a collab holomem, you may bloom your center holomem <Houshou Marine> that bloomed this turn once more using a blue holomem from your hand."),
        "hEB01-003" => Some("\"Koyo Color Observation\"-- Assistants Only\nIncrease the number of cards revealed from the top of your deck by your Oshi Skill and the abilities of your yellow <Hakui Koyori> by +1 for each <Koyori's Assistants> on your stage."),
        "hBP07-001" => Some("Hoof, Hoof, Live\nWhen your <Tsunomaki Watame> used Arts, put the top card of your deck as holo Power."),
        "hBP07-004" => Some("Haachama Now\n[1/Turn] During your turn, when your <Akai Haato> is returned from your stage to your deck by your ability, draw 2 cards."),
        "hBP07-006" => Some("ETERNiTY FRONTiER\nYour center holomem <AZKi> gets Arts+20 for each of your holo Power."),
        _ => None,
    }
}

fn normalize_oshi_skill_linebreaks(text: &str) -> (String, bool) {
    if text.is_empty() || text.contains('\n') {
        return (text.to_string(), false);
    }
    let mut updated = text.to_string();
    let mut changed = false;
    for marker in [" [1/Turn] ", " [1/Game] "] {
        if updated.contains(marker) {
            updated = updated.replace(marker, &format!("\n{}", &marker[1..]));
            changed = true;
        }
    }
    (updated, changed)
}

fn reconcile_oshi_skills(cards: &mut [CardRecord]) {
    const OSHI_PREFIXES: [&str; 3] = ["Oshi Stage Skill: ", "Oshi Skill: ", "SP Oshi Skill: "];
    for c in cards.iter_mut() {
        if c.item_category != "card" || c.card_type != "Oshi Holomem" {
            continue;
        }
        let mut changed = false;
        let (norm_oshi, c1) = normalize_oshi_skill_linebreaks(&c.oshi_skill);
        if c1 {
            c.oshi_skill = norm_oshi;
            changed = true;
        }
        let (norm_sp, c2) = normalize_oshi_skill_linebreaks(&c.sp_oshi_skill);
        if c2 {
            c.sp_oshi_skill = norm_sp;
            changed = true;
        }

        if !c.effect_text.is_empty() {
            let mut parts: Vec<String> = c
                .effect_text
                .split("\n\n")
                .map(|s| s.to_string())
                .collect();
            let mut effect_changed = false;
            for part in parts.iter_mut() {
                for prefix in OSHI_PREFIXES {
                    if let Some(body) = part.strip_prefix(prefix) {
                        let (norm_body, body_changed) = normalize_oshi_skill_linebreaks(body);
                        if body_changed {
                            *part = format!("{prefix}{norm_body}");
                            effect_changed = true;
                        }
                        break;
                    }
                }
            }
            if effect_changed {
                c.effect_text = parts.join("\n\n");
                changed = true;
            }
        }

        let has_stage = c
            .effect_text
            .split("\n\n")
            .any(|sec| sec.starts_with("Oshi Stage Skill: "));
        if !has_stage {
            if let Some(ov) = lookup_oshi_stage_skill_override(&c.card_number) {
                let stage_sec = format!("Oshi Stage Skill: {ov}");
                c.effect_text = if c.effect_text.trim().is_empty() {
                    stage_sec
                } else {
                    format!("{stage_sec}\n\n{}", c.effect_text)
                };
                changed = true;
            }
        }

        if changed {
            c.sanitized_flag = true;
        }
    }
}

/// Second-pass reconciliation across sibling printings sharing `card_number`
/// (fixes HBP06/hSD10/hSD11 overrides, Buzz reprints, and UR Color typos).
pub fn reconcile_cards_by_number(cards: &mut [CardRecord]) {
    reconcile_oshi_skills(cards);
    let mut groups: HashMap<String, Vec<usize>> = HashMap::new();
    for (idx, c) in cards.iter().enumerate() {
        if c.item_category != "card" || c.card_type == "Support" {
            continue;
        }
        let cn = c.card_number.trim();
        if !cn.is_empty() {
            groups.entry(cn.to_string()).or_default().push(idx);
        }
    }

    for (cn, idxs) in groups {
        let is_buzz = is_hbp06_buzz_card_number(&cn)
            || idxs.iter().any(|&i| cards[i].card_type == "Buzz Holomem");
        if is_buzz {
            for &i in &idxs {
                if cards[i].card_type != "Oshi Holomem" && cards[i].card_type != "Buzz Holomem" {
                    cards[i].card_type = "Buzz Holomem".to_string();
                    cards[i].sanitized_flag = true;
                }
            }
        }

        let override_bloom = lookup_card_number_bloom_override(&cn).map(str::to_string);
        let has_override_bloom = override_bloom.is_some();
        let known_bloom = override_bloom.or_else(|| {
            if is_hbp06_buzz_card_number(&cn) {
                Some("1st".to_string())
            } else {
                idxs.iter()
                    .map(|&i| cards[i].bloom_level.trim())
                    .find(|s| !s.is_empty())
                    .map(|s| s.to_string())
            }
        });
        if let Some(bloom) = known_bloom {
            for &i in &idxs {
                let is_holomem =
                    cards[i].card_type == "Holomem" || cards[i].card_type == "Buzz Holomem";
                let needs_update = if has_override_bloom {
                    cards[i].bloom_level != bloom
                } else {
                    cards[i].bloom_level.trim().is_empty()
                };
                if is_holomem && needs_update {
                    cards[i].bloom_level = bloom.clone();
                    cards[i].sanitized_flag = true;
                }
            }
        }

        const UNLIM_RULE_TEXT: &str = "[Extra] You may include any number of this holomem in the deck";
        let has_unlimited_debut_rule = matches!(cn.as_str(), "hBP06-015" | "hSD10-007")
            || idxs.iter().any(|&i| {
                (cards[i].card_type == "Holomem" || cards[i].card_type == "Buzz Holomem")
                    && cards[i].bloom_level.eq_ignore_ascii_case("Debut")
                    && cards[i]
                        .effect_text
                        .to_lowercase()
                        .contains("you may include any number")
            });
        if has_unlimited_debut_rule {
            for &i in &idxs {
                let is_debut_holomem = (cards[i].card_type == "Holomem"
                    || cards[i].card_type == "Buzz Holomem")
                    && cards[i].bloom_level.eq_ignore_ascii_case("Debut");
                if is_debut_holomem
                    && !cards[i]
                        .effect_text
                        .to_lowercase()
                        .contains("you may include any number")
                {
                    if cards[i].special_rules.trim().is_empty() {
                        cards[i].special_rules = UNLIM_RULE_TEXT.to_string();
                    }
                    if cards[i].effect_text.trim().is_empty() {
                        cards[i].effect_text = format!("Special Rules: {UNLIM_RULE_TEXT}");
                    } else {
                        cards[i].effect_text =
                            format!("{}\n\nSpecial Rules: {UNLIM_RULE_TEXT}", cards[i].effect_text.trim_end());
                    }
                    cards[i].sanitized_flag = true;
                }
            }
        }

        if let Some(override_color) = lookup_card_number_color_override(&cn) {
            for &i in &idxs {
                if cards[i].color != override_color {
                    cards[i].color = override_color.to_string();
                    cards[i].sanitized_flag = true;
                }
            }
            continue;
        }

        let mut counts: HashMap<String, usize> = HashMap::new();
        let mut arts_cols: Vec<&'static str> = Vec::new();
        for &i in &idxs {
            let col = cards[i].color.trim();
            if !col.is_empty() && col != "Colorless" {
                *counts.entry(col.to_string()).or_insert(0) += 1;
            }
            if arts_cols.is_empty() {
                arts_cols = extract_arts_colors(&cards[i].arts1, &cards[i].arts2);
            }
        }

        if let Some((winning_color, _)) = counts.into_iter().max_by_key(|(col, count)| {
            let is_multi = usize::from(col.contains(" / "));
            let arts_match = usize::from(arts_cols.iter().any(|ac| col.contains(ac)));
            (*count, is_multi, arts_match)
        }) {
            for &i in &idxs {
                if cards[i].color != winning_color {
                    cards[i].color = winning_color.clone();
                    cards[i].sanitized_flag = true;
                }
            }
        }
    }

    reconcile_tags_and_subtypes(cards);
    // Apply after Bloom-level reconciliation, including reprints with missing raw levels.
    for card in cards {
        crate::arts_critical::reconcile(card);
    }
}

fn normalize_holomem_base_name(raw_name: &str) -> String {
    static RE_PARENS: OnceLock<Regex> = OnceLock::new();
    static RE_CODE_SUFFIX: OnceLock<Regex> = OnceLock::new();
    static RE_WS: OnceLock<Regex> = OnceLock::new();

    let re_parens = RE_PARENS.get_or_init(|| Regex::new(r"\s*\([^)]*\)").expect("valid regex"));
    let re_code = RE_CODE_SUFFIX
        .get_or_init(|| Regex::new(r"(?i)\s*-\s*h[a-z]{2}\d+-\d+.*$").expect("valid regex"));
    let re_ws = RE_WS.get_or_init(|| Regex::new(r"\s+").expect("valid regex"));

    let stripped = re_parens.replace_all(raw_name, "");
    let no_code = re_code.replace_all(&stripped, "");
    let clean = re_ws.replace_all(no_code.trim(), " ").trim().to_string();
    if clean.eq_ignore_ascii_case("Ouro Kuronii") {
        return "Ouro Kronii".to_string();
    }
    clean
}

fn parse_tag_tokens(raw_tags: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut seen: Vec<String> = Vec::new();
    for part in raw_tags.split([';', ',']) {
        let trimmed = part.trim();
        if trimmed.is_empty() {
            continue;
        }
        let with_hash = if trimmed.starts_with('#') {
            trimmed.to_string()
        } else {
            format!("#{trimmed}")
        };
        let norm = with_hash.to_lowercase();
        if !seen.contains(&norm) {
            seen.push(norm);
            out.push(with_hash);
        }
    }
    out
}

fn reconcile_tags_and_subtypes(cards: &mut [CardRecord]) {
    // 1) Exact overrides for new cards whose TCGCSV rows omit tags/subtypes
    for c in cards.iter_mut() {
        if c.item_category != "card" {
            continue;
        }
        let cn_upper = c.card_number.trim().to_ascii_uppercase();
        match cn_upper.as_str() {
            "HBP06-084" => {
                if c.tags.trim().is_empty() {
                    c.tags = "#JP;#holoX;#Kemomimi".to_string();
                    c.sanitized_flag = true;
                }
            }
            "HBP06-083" => {
                if c.tags.trim().is_empty() {
                    c.tags = "#JP;#Gen 2;#Gen 4;#Bird;#Kemomimi;#Singing".to_string();
                    c.sanitized_flag = true;
                }
            }
            "HBP06-097" => {
                if c.tags.trim().is_empty() {
                    c.tags = "#Buzz Merch".to_string();
                    c.sanitized_flag = true;
                }
                if c.subtype.trim().is_empty() {
                    c.subtype = "Tool".to_string();
                    c.sanitized_flag = true;
                }
            }
            "HBP06-085" => {
                if c.subtype.trim().is_empty() {
                    c.subtype = "Item".to_string();
                    c.sanitized_flag = true;
                }
            }
            _ => {}
        }
    }

    // 2) Propagate tags and Support subtypes across sibling printings sharing `card_number`
    let mut by_cn: HashMap<String, Vec<usize>> = HashMap::new();
    for (idx, c) in cards.iter().enumerate() {
        if c.item_category != "card" {
            continue;
        }
        let cn = c.card_number.trim().to_ascii_uppercase();
        if !cn.is_empty() {
            by_cn.entry(cn).or_default().push(idx);
        }
    }

    for idxs in by_cn.values() {
        let mut tag_counts: HashMap<String, usize> = HashMap::new();
        let mut subtype_counts: HashMap<String, usize> = HashMap::new();
        for &i in idxs {
            let tg = cards[i].tags.trim();
            if !tg.is_empty() {
                *tag_counts.entry(tg.to_string()).or_insert(0) += 1;
            }
            if cards[i].card_type == "Support" {
                let st = cards[i].subtype.trim();
                if !st.is_empty() {
                    *subtype_counts.entry(st.to_string()).or_insert(0) += 1;
                }
            }
        }
        if let Some((winning_tags, _)) = tag_counts
            .into_iter()
            .max_by_key(|(t, cnt)| (*cnt, parse_tag_tokens(t).len(), t.len()))
        {
            for &i in idxs {
                if cards[i].tags.trim().is_empty() {
                    cards[i].tags = winning_tags.clone();
                    cards[i].sanitized_flag = true;
                }
            }
        }
        if let Some((winning_sub, _)) = subtype_counts.into_iter().max_by_key(|(_, cnt)| *cnt) {
            for &i in idxs {
                if cards[i].card_type == "Support" && cards[i].subtype.trim().is_empty() {
                    cards[i].subtype = winning_sub.clone();
                    cards[i].sanitized_flag = true;
                }
            }
        }
    }

    // 3) Holomem / Buzz Holomem base-name tag intersection fallback
    let mut tag_sets_by_name: HashMap<String, Vec<Vec<String>>> = HashMap::new();
    for c in cards.iter() {
        if c.item_category != "card" {
            continue;
        }
        if c.card_type != "Holomem" && c.card_type != "Buzz Holomem" {
            continue;
        }
        let toks = parse_tag_tokens(&c.tags);
        if toks.is_empty() {
            continue;
        }
        let base_low = normalize_holomem_base_name(&c.name).to_lowercase();
        if !base_low.is_empty() {
            tag_sets_by_name.entry(base_low).or_default().push(toks);
        }
    }

    let mut common_tags_by_name: HashMap<String, String> = HashMap::new();
    for (base_low, sets) in tag_sets_by_name {
        if let Some(first) = sets.first() {
            let common: Vec<String> = first
                .iter()
                .filter(|tok| {
                    let t_low = tok.to_lowercase();
                    sets.iter()
                        .all(|other| other.iter().any(|o| o.to_lowercase() == t_low))
                })
                .cloned()
                .collect();
            if !common.is_empty() {
                common_tags_by_name.insert(base_low, common.join(";"));
            }
        }
    }

    for c in cards.iter_mut() {
        if c.item_category != "card" {
            continue;
        }
        if (c.card_type == "Holomem" || c.card_type == "Buzz Holomem") && c.tags.trim().is_empty() {
            let base_low = normalize_holomem_base_name(&c.name).to_lowercase();
            let resolved = common_tags_by_name.get(&base_low).cloned().or_else(|| {
                match base_low.as_str() {
                    "isaki riona" | "kikirara vivi" | "mizumiya su" => {
                        Some("#DEV_IS;#FLOW GLOW".to_string())
                    }
                    "lambduck" => Some("#JP;#Gen 2;#Gen 4;#Bird;#Kemomimi;#Singing".to_string()),
                    "ai koyori" => Some("#JP;#holoX;#Kemomimi".to_string()),
                    _ => None,
                }
            });
            if let Some(tags) = resolved {
                c.tags = tags;
                c.sanitized_flag = true;
            }
        }

        // 4) Support subtype inference fallback
        if c.card_type == "Support" && c.subtype.trim().is_empty() {
            let eff_low = c.effect_text.to_lowercase();
            let base_name = normalize_holomem_base_name(&c.name);
            let inferred = if contains_word_ascii_ci(&eff_low, "this tool") {
                "Tool"
            } else if contains_word_ascii_ci(&eff_low, "this mascot") {
                "Mascot"
            } else if contains_word_ascii_ci(&eff_low, "this fan") {
                "Fan"
            } else if contains_word_ascii_ci(&eff_low, "this staff") {
                "Staff"
            } else if contains_word_ascii_ci(&eff_low, "this item")
                || contains_word_ascii_ci(&base_name, "pc")
            {
                "Item"
            } else {
                "Event"
            };
            c.subtype = inferred.to_string();
            c.sanitized_flag = true;
        }
    }
}

fn capitalize_first(s: &str) -> String {
    let mut chars = s.chars();
    match chars.next() {
        None => String::new(),
        Some(first) => first.to_uppercase().collect::<String>() + &chars.as_str().to_lowercase(),
    }
}

fn normalize_bloom_level(raw: Option<&str>) -> String {
    let val = raw.unwrap_or("").trim();
    match val.to_lowercase().as_str() {
        "" => String::new(),
        "spot" => "Spot".to_string(),
        "debut" => "Debut".to_string(),
        "1st" => "1st".to_string(),
        "2nd" => "2nd".to_string(),
        _ => val.to_string(),
    }
}

fn parse_first_int(raw: Option<&str>) -> Option<i64> {
    static RE_INT: OnceLock<Regex> = OnceLock::new();
    let val = raw?.trim();
    if val.is_empty() {
        return None;
    }
    let re = RE_INT.get_or_init(|| Regex::new(r"\d+").expect("valid regex"));
    re.find(val).and_then(|m| m.as_str().parse::<i64>().ok())
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawGroupsEnvelope {
    #[serde(default)]
    results: Vec<RawGroup>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawGroup {
    group_id: i64,
    name: String,
    #[serde(default)]
    abbreviation: Option<String>,
    #[serde(default)]
    is_supplemental: bool,
    #[serde(default)]
    published_on: Option<String>,
    #[serde(default)]
    modified_on: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawProductsEnvelope {
    #[serde(default)]
    results: Vec<RawProduct>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawProduct {
    product_id: i64,
    #[serde(default)]
    group_id: i64,
    #[serde(default)]
    name: String,
    #[serde(default)]
    clean_name: Option<String>,
    #[serde(default)]
    image_url: Option<String>,
    #[serde(default)]
    url: Option<String>,
    #[serde(default)]
    modified_on: Option<String>,
    #[serde(default)]
    extended_data: Option<Vec<RawExtendedField>>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawExtendedField {
    #[serde(default)]
    name: String,
    #[serde(default)]
    value: String,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPricesEnvelope {
    #[serde(default)]
    results: Vec<RawPrice>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RawPrice {
    product_id: i64,
    #[serde(default)]
    low_price: Option<f64>,
    #[serde(default)]
    mid_price: Option<f64>,
    #[serde(default)]
    high_price: Option<f64>,
    #[serde(default)]
    market_price: Option<f64>,
    #[serde(default)]
    direct_low_price: Option<f64>,
    #[serde(default)]
    sub_type_name: Option<String>,
}

/// Directly scan `resources/groups.json` and `resources/editions/*/products.json`,
/// `prices.json`, `ProductsAndPrices.csv`, apply Rust RFC-4180 CSV + HTML sanitization,
/// and return normalized editions, cards, and an audit report.
pub fn build_catalog_from_raw_resources(
    resources_dir: &Path,
) -> Result<(Vec<Edition>, Vec<CardRecord>, AuditReport)> {
    let groups_path = resources_dir.join("groups.json");
    let groups_raw = fs::read_to_string(&groups_path)
        .with_context(|| format!("Reading {}", groups_path.display()))?;
    let groups_env: RawGroupsEnvelope =
        serde_json::from_str(&groups_raw).context("Parsing groups.json")?;

    let mut folder_by_group: HashMap<i64, String> = HashMap::new();
    let editions_dir = resources_dir.join("editions");
    let mut edition_dirs = Vec::new();
    if editions_dir.is_dir() {
        for entry in fs::read_dir(&editions_dir)? {
            let entry = entry?;
            let path = entry.path();
            if path.is_dir() {
                if let Some(dir_name) = path.file_name().and_then(|s| s.to_str()) {
                    if let Some(prefix) = dir_name.split('_').next() {
                        if let Ok(gid) = prefix.parse::<i64>() {
                            folder_by_group.insert(gid, dir_name.to_string());
                        }
                    }
                }
                edition_dirs.push(path);
            }
        }
    }
    edition_dirs.sort();

    let mut group_map: HashMap<i64, Edition> = HashMap::new();
    let mut editions: Vec<Edition> = Vec::with_capacity(groups_env.results.len());
    for g in groups_env.results {
        let ed = Edition {
            group_id: g.group_id,
            name: g.name,
            abbreviation: g.abbreviation.unwrap_or_default(),
            is_supplemental: g.is_supplemental,
            published_on: g.published_on.unwrap_or_default(),
            modified_on: g.modified_on.unwrap_or_default(),
            folder_name: folder_by_group.get(&g.group_id).cloned().unwrap_or_default(),
        };
        group_map.insert(ed.group_id, ed.clone());
        editions.push(ed);
    }

    let mut cards = Vec::new();
    let mut seen_pids: HashSet<i64> = HashSet::new();
    let mut discovered_keys: BTreeSet<String> = BTreeSet::new();
    let mut report = AuditReport::default();

    for ed_dir in edition_dirs {
        let products_file = ed_dir.join("products.json");
        if !products_file.exists() {
            continue;
        }
        report.editions_processed += 1;

        let prod_text = fs::read_to_string(&products_file)?;
        let prod_env: RawProductsEnvelope = serde_json::from_str(&prod_text)
            .with_context(|| format!("Parsing {}", products_file.display()))?;

        let mut prices_by_pid: HashMap<i64, Vec<RawPrice>> = HashMap::new();
        let prices_file = ed_dir.join("prices.json");
        if prices_file.exists() {
            let price_text = fs::read_to_string(&prices_file)?;
            let price_env: RawPricesEnvelope = serde_json::from_str(&price_text)
                .with_context(|| format!("Parsing {}", prices_file.display()))?;
            for pr in price_env.results {
                prices_by_pid.entry(pr.product_id).or_default().push(pr);
            }
        }

        let mut csv_by_pid: HashMap<i64, HashMap<String, String>> = HashMap::new();
        let csv_file = ed_dir.join("ProductsAndPrices.csv");
        if csv_file.exists() {
            let raw_csv = fs::read_to_string(&csv_file)?;
            let mut raw_lines = raw_csv.lines();
            if let Some(header_line) = raw_lines.next() {
                let expected_cols = header_line.split(',').count();
                for line in raw_lines {
                    if line.split(',').count() != expected_cols {
                        report.naive_csv_broken_rows += 1;
                    }
                }
            }
            for row in parse_rfc4180_csv(&raw_csv) {
                report.csv_rows_parsed += 1;
                if let Some(pid) = row.get("productId").and_then(|s| s.trim().parse::<i64>().ok()) {
                    let joined: String = row
                        .iter()
                        .filter(|(k, v)| !v.is_empty() && (k.starts_with("ext") || *k == "name" || *k == "cleanName"))
                        .map(|(_, v)| v.as_str())
                        .collect::<Vec<_>>()
                        .join(" ");
                    if joined.contains(',') {
                        report.csv_rows_with_commas_in_text += 1;
                    }
                    if joined.contains('\n') || joined.contains('\r') {
                        report.csv_rows_with_newlines_in_text += 1;
                    }
                    if joined.contains('"') {
                        report.csv_rows_with_quotes_in_text += 1;
                    }
                    csv_by_pid.entry(pid).or_insert(row);
                }
            }
        }

        for prod in prod_env.results {
            if !seen_pids.insert(prod.product_id) {
                report.duplicate_products_skipped += 1;
                continue;
            }
            report.total_products += 1;

            let mut ext_map: HashMap<String, String> = HashMap::new();
            for item in prod.extended_data.unwrap_or_default() {
                let k = item.name.trim().to_string();
                let v = item.value.trim().to_string();
                if !k.is_empty() {
                    discovered_keys.insert(k.clone());
                    ext_map.insert(k, v);
                }
            }

            let csv_row = csv_by_pid.get(&prod.product_id);
            let get_field = |ext_key: &str, csv_key: &str| -> String {
                ext_map
                    .get(ext_key)
                    .cloned()
                    .filter(|s| !s.is_empty())
                    .or_else(|| csv_row.and_then(|r| r.get(csv_key)).cloned())
                    .unwrap_or_default()
            };

            let raw_rarity = get_field("Rarity", "extRarity");
            let raw_number = get_field("Number", "extNumber");
            let item_category = if !raw_rarity.is_empty() || !raw_number.is_empty() || !ext_map.is_empty() {
                report.total_cards += 1;
                "card".to_string()
            } else {
                report.total_sealed += 1;
                "sealed".to_string()
            };

            let (rarity_code, rarity_name) = rarity_to_code(&raw_rarity, &prod.name);
            let card_number = raw_number.trim().to_string();
            let (card_type, type_inferred) = normalize_card_type(
                ext_map
                    .get("CardType")
                    .map(String::as_str)
                    .or_else(|| csv_row.and_then(|r| r.get("extCardType")).map(String::as_str)),
                &rarity_name,
                &card_number,
                &ext_map,
                &prod.name,
                &item_category,
            );
            if type_inferred {
                report.missing_card_type_inferred += 1;
            }

            let raw_oshi_stage = get_field("Oshi Stage Skill", "extOshiStageSkill");
            let raw_oshi = get_field("Oshi Skill", "extOshiSkill");
            let raw_sp_oshi = get_field("SP Oshi Skill", "extSPOshiSkill");
            let raw_keyword = get_field("Keyword", "extKeyword");
            let raw_arts1 = get_field("Arts 1", "extArts1");
            let raw_arts2 = get_field("Arts 2", "extArts2");
            let raw_special = get_field("Special Rules", "extSpecialRules");
            let raw_desc = get_field("Description", "extDescription");

            let (mut oshi_stage_skill, f0) = sanitize_effect_text(&raw_oshi_stage);
            let (mut oshi_skill, f1) = sanitize_effect_text(&raw_oshi);
            let (mut sp_oshi_skill, f2) = sanitize_effect_text(&raw_sp_oshi);
            let (keyword_text, f3) = sanitize_effect_text(&raw_keyword);
            let (arts1, f4) = sanitize_effect_text(&raw_arts1);
            let (arts2, f5) = sanitize_effect_text(&raw_arts2);
            let (special_rules, f6) = sanitize_effect_text(&raw_special);
            let (description_text, f7) = sanitize_effect_text(&raw_desc);

            let mut oshi_stage_inferred = false;
            let mut oshi_linebreak_fixed = false;
            if card_type == "Oshi Holomem" {
                if oshi_stage_skill.is_empty() {
                    if let Some(ov) = lookup_oshi_stage_skill_override(&card_number) {
                        oshi_stage_skill = ov.to_string();
                        oshi_stage_inferred = true;
                    }
                }
                let (ns0, c0) = normalize_oshi_skill_linebreaks(&oshi_stage_skill);
                let (ns1, c1) = normalize_oshi_skill_linebreaks(&oshi_skill);
                let (ns2, c2) = normalize_oshi_skill_linebreaks(&sp_oshi_skill);
                if c0 {
                    oshi_stage_skill = ns0;
                    oshi_linebreak_fixed = true;
                }
                if c1 {
                    oshi_skill = ns1;
                    oshi_linebreak_fixed = true;
                }
                if c2 {
                    sp_oshi_skill = ns2;
                    oshi_linebreak_fixed = true;
                }
            }

            let flags = [f0, f1, f2, f3, f4, f5, f6, f7];
            let had_html = flags.iter().any(|f| f.had_html);
            let had_spacing = flags.iter().any(|f| f.had_spacing_fix) || oshi_linebreak_fixed;
            let had_typo = flags.iter().any(|f| f.had_typo_fix);
            let had_comma = flags.iter().any(|f| f.had_comma);
            let had_crlf = flags.iter().any(|f| f.had_crlf);
            let had_quotes = flags.iter().any(|f| f.had_quotes);

            if had_html {
                report.descriptions_html_cleaned += 1;
            }
            if had_spacing {
                report.spacing_bugs_fixed += 1;
            }
            if had_typo {
                report.typos_fixed += 1;
            }

            let mut sections = Vec::new();
            if !oshi_stage_skill.is_empty() {
                sections.push(format!("Oshi Stage Skill: {oshi_stage_skill}"));
            }
            if !oshi_skill.is_empty() {
                sections.push(format!("Oshi Skill: {oshi_skill}"));
            }
            if !sp_oshi_skill.is_empty() {
                sections.push(format!("SP Oshi Skill: {sp_oshi_skill}"));
            }
            if !keyword_text.is_empty() {
                sections.push(format!("Keyword: {keyword_text}"));
            }
            if !arts1.is_empty() {
                sections.push(format!("Arts 1: {arts1}"));
            }
            if !arts2.is_empty() {
                sections.push(format!("Arts 2: {arts2}"));
            }
            if !special_rules.is_empty() {
                sections.push(format!("Special Rules: {special_rules}"));
            }
            if !description_text.is_empty() {
                sections.push(description_text.clone());
            }
            let effect_text = sections.join("\n\n");
            let raw_description = [
                &raw_oshi_stage,
                &raw_oshi,
                &raw_sp_oshi,
                &raw_keyword,
                &raw_arts1,
                &raw_arts2,
                &raw_special,
                &raw_desc,
            ]
            .into_iter()
            .filter(|s| !s.is_empty())
            .cloned()
            .collect::<Vec<_>>()
            .join(" | ");

            let (color, color_inferred) = normalize_color(
                ext_map
                    .get("Color")
                    .map(String::as_str)
                    .or_else(|| csv_row.and_then(|r| r.get("extColor")).map(String::as_str)),
                &card_type,
                &arts1,
                &arts2,
                &prod.name,
                &item_category,
                &card_number,
            );
            if color_inferred {
                report.missing_color_inferred += 1;
            }

            let bloom_level = normalize_bloom_level(
                ext_map
                    .get("BloomLevel")
                    .map(String::as_str)
                    .or_else(|| csv_row.and_then(|r| r.get("extBloomLevel")).map(String::as_str)),
            );
            let subtype = get_field("Subtype", "extSubtype");
            let hp = parse_first_int(Some(&get_field("HP", "extHP")));
            let life = parse_first_int(Some(&get_field("Life", "extLife")));
            let baton_pass = get_field("Baton Pass", "extBatonPass");
            let tags = get_field("Tags", "extTags");

            let price_list = prices_by_pid.get(&prod.product_id);
            let normal_p = price_list.and_then(|list| {
                list.iter()
                    .find(|p| p.sub_type_name.as_deref().unwrap_or("").eq_ignore_ascii_case("normal"))
                    .or_else(|| {
                        list.iter().find(|p| {
                            !p.sub_type_name
                                .as_deref()
                                .unwrap_or("")
                                .eq_ignore_ascii_case("foil")
                        })
                    })
            });
            let foil_p = price_list.and_then(|list| {
                list.iter()
                    .find(|p| p.sub_type_name.as_deref().unwrap_or("").eq_ignore_ascii_case("foil"))
            });
            let primary_p = normal_p.or(foil_p);

            let foil_market_price = foil_p.and_then(|p| p.market_price);
            let foil_low_price = foil_p.and_then(|p| p.low_price);
            let market_price = primary_p
                .and_then(|p| p.market_price)
                .or(foil_market_price)
                .or_else(|| csv_row.and_then(|r| r.get("marketPrice")).and_then(|s| s.parse::<f64>().ok()));
            let low_price = primary_p
                .and_then(|p| p.low_price)
                .or(foil_low_price)
                .or_else(|| csv_row.and_then(|r| r.get("lowPrice")).and_then(|s| s.parse::<f64>().ok()));
            let mid_price = primary_p.and_then(|p| p.mid_price);
            let high_price = primary_p.and_then(|p| p.high_price);
            let direct_low_price = primary_p.and_then(|p| p.direct_low_price);
            let price_subtype = primary_p
                .and_then(|p| p.sub_type_name.clone())
                .unwrap_or_else(|| "Normal".to_string());

            let ed_meta = group_map.get(&prod.group_id);
            let edition_name = ed_meta
                .map(|e| e.name.clone())
                .unwrap_or_else(|| ed_dir.file_name().unwrap_or_default().to_string_lossy().into_owned());
            let edition_abbr = ed_meta.map(|e| e.abbreviation.clone()).unwrap_or_default();

            let sanitized_flag = had_comma
                || had_html
                || had_crlf
                || had_quotes
                || had_spacing
                || had_typo
                || type_inferred
                || color_inferred
                || oshi_stage_inferred;

            if (had_comma || had_html || had_spacing || had_typo || type_inferred)
                && report.examples.len() < 15
            {
                let mut issues = Vec::new();
                if had_comma {
                    issues.push("comma_in_effect_text".to_string());
                }
                if had_html {
                    issues.push("html_tags_stripped".to_string());
                }
                if had_crlf {
                    issues.push("multiline_crlf_normalized".to_string());
                }
                if had_quotes {
                    issues.push("embedded_quotes_escaped".to_string());
                }
                if had_spacing {
                    issues.push("missing_space_after_label".to_string());
                }
                if had_typo {
                    issues.push("bracket_quote_typo_repaired".to_string());
                }
                if type_inferred {
                    issues.push("missing_card_type_inferred".to_string());
                }
                if color_inferred {
                    issues.push("missing_color_inferred".to_string());
                }
                report.examples.push(AuditExample {
                    product_id: prod.product_id,
                    name: prod.name.clone(),
                    card_number: card_number.clone(),
                    issues_fixed: issues,
                    raw_snippet: raw_description.chars().take(260).collect(),
                    cleaned_snippet: effect_text.chars().take(260).collect(),
                });
            }

            cards.push(CardRecord {
                product_id: prod.product_id,
                group_id: prod.group_id,
                edition_name,
                edition_abbr,
                clean_name: prod.clean_name.unwrap_or_else(|| prod.name.clone()),
                name: prod.name,
                image_url: prod.image_url.unwrap_or_default(),
                url: prod.url.unwrap_or_default(),
                item_category,
                card_number,
                rarity: rarity_code,
                rarity_name,
                card_type,
                subtype,
                color,
                bloom_level,
                hp,
                life,
                baton_pass,
                tags,
                oshi_skill,
                sp_oshi_skill,
                keyword_text,
                arts1,
                arts2,
                special_rules,
                description_text,
                effect_text,
                raw_description,
                market_price,
                low_price,
                mid_price,
                high_price,
                direct_low_price,
                foil_market_price,
                foil_low_price,
                price_subtype,
                sanitized_flag,
                had_comma_or_html: had_comma || had_html,
                modified_on: prod.modified_on.unwrap_or_default(),
            });
        }
    }

    reconcile_cards_by_number(&mut cards);
    report.discovered_extended_keys = discovered_keys.into_iter().collect();
    Ok((editions, cards, report))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rfc4180_csv_preserves_embedded_commas_newlines_and_quotes() {
        let csv_sample = concat!(
            "productId,name,extDescription,marketPrice\n",
            "645575,\"Amane Kanata (OSR)\",\"[holo Power: -2] During this turn, 1 of your holomem gets Arts+50, and draws 1 card.<br>\"\"Squish\"\" effect.\",12.50\n",
            "645771,\"Idol Microphone (U)\",\"LIMITEDUsable only 1 per turn.\nLook at top 4, reveal any number.\",0.25\n"
        );
        let rows = parse_rfc4180_csv(csv_sample);
        assert_eq!(rows.len(), 2);
        assert_eq!(rows[0].get("productId").map(String::as_str), Some("645575"));
        assert_eq!(rows[0].get("marketPrice").map(String::as_str), Some("12.50"));
        assert!(rows[0]
            .get("extDescription")
            .unwrap()
            .contains("\"Squish\" effect."));
        assert_eq!(rows[1].get("marketPrice").map(String::as_str), Some("0.25"));
        assert!(rows[1]
            .get("extDescription")
            .unwrap()
            .contains('\n'));
    }

    #[test]
    fn sanitize_effect_text_cleans_html_typos_and_spacing() {
        let raw = r#"LIMITEDUsable only 1 per turn.<br>Reveal 1 "Stone Axe> from your deck, and attach it to ]green cheers]."#;
        let (clean, flags) = sanitize_effect_text(raw);
        assert!(flags.had_html);
        assert!(flags.had_comma);
        assert!(flags.had_spacing_fix);
        assert!(flags.had_typo_fix);
        assert!(clean.contains("LIMITED: Usable only 1 per turn."));
        assert!(clean.contains("\"Stone Axe\""));
        assert!(clean.contains("[green cheers]"));
        assert!(!clean.contains("<br>"));
    }

    #[test]
    fn sanitize_effect_text_preserves_angle_refs_and_fixes_tcgcsv_corruptions() {
        let raw1 = "If you would roll a die for <Sakura Miko> or <Aki Rosenthal>, get +70 for each <35P>.";
        let (clean1, flags1) = sanitize_effect_text(raw1);
        assert!(!flags1.had_html);
        assert_eq!(clean1, raw1);

        let raw2 = concat!(
            "[Nenter Position·Nollab Position Only]Required -1 [Nolorless] with [#Shirakami's Nharacter] ",
            "and <Mori Nalliope's Scythe) or (Death-sensei>.<br>",
            "If (Usada Pekora> uses [Center PositionCollab Position Only][+R50] or [R +50] [#IDGen 3], ",
            "see (Mori Calliop)e and return 2 holomem with [1N].<br>",
            "\"Bloom Effect\" Gothic Doll><br>",
            "[GGG]\nSecret Shared Key<br>",
            "<a href=\"https://en.hololive-official-cardgame.com/errata/007/\">This card has been officially errata'd.</a>\nwned)."
        );
        let (clean2, flags2) = sanitize_effect_text(raw2);
        assert!(flags2.had_html);
        assert!(flags2.had_typo_fix);
        assert!(clean2.contains("[Center Position·Collab Position Only]"));
        assert!(clean2.contains("[Colorless]"));
        assert!(clean2.contains("[#Shirakami's Character]"));
        assert!(clean2.contains("<Mori Calliope's Scythe> or <Death-sensei>"));
        assert!(clean2.contains("<Usada Pekora>"));
        assert!(clean2.contains("[R+50]"));
        assert!(clean2.contains("[#ID Gen 3]"));
        assert!(clean2.contains("<Mori Calliope>"));
        assert!(clean2.contains("return 2 holomem with [#EN]"));
        assert!(clean2.contains("\"Bloom Effect\" Gothic Doll"));
        assert!(!clean2.contains("Gothic Doll>"));
        assert!(clean2.contains("[GGG] Secret Shared Key"));
        assert!(clean2.contains("This card has been officially errata'd."));
        assert!(!clean2.contains("<a href"));
        assert!(!clean2.contains("wned)."));
    }

    #[test]
    fn infers_missing_card_type_and_color_accurately() {
        let mut ext = HashMap::new();
        ext.insert("Rarity".to_string(), "Promo".to_string());
        ext.insert("Number".to_string(), "hBP06-060".to_string());
        ext.insert("HP".to_string(), "210".to_string());
        let (ct, ct_inf) = normalize_card_type(None, "Promo", "hBP06-060", &ext, "Mori Calliope (P)", "card");
        assert_eq!(ct, "Holomem");
        assert!(ct_inf);

        // HBP06-060 is verified Blue despite [N] Arts costs
        let (color, color_inf) = normalize_color(None, &ct, "[N] Bull's-Eye!!!! (60)", "", "Mori Calliope (P)", "card", "hBP06-060");
        assert_eq!(color, "Blue");
        assert!(color_inf);

        // Mixed [BN] / [PN] Arts brackets infer base colors when no cardNumber override applies
        let (color_bn, _) = normalize_color(None, "Holomem", "[BN] Sweet Obsession (100)", "", "Mizumiya Su (RR)", "card", "hSD11-009");
        assert_eq!(color_bn, "Blue");
        let (color_pn, _) = normalize_color(None, "Holomem", "[PN] Vigilance Venus (80+)", "", "Kikirara Vivi (RR)", "card", "hBP99-001");
        assert_eq!(color_pn, "Purple");

        // hBP06-013 is classified as Buzz Holomem and White
        let (buzz_ct, _) = normalize_card_type(None, "Rare", "hBP06-013", &ext, "Raora Panthera (R)", "card");
        assert_eq!(buzz_ct, "Buzz Holomem");
        assert_eq!(lookup_card_number_color_override("hBP06-055"), Some("Blue"));
    }

    #[test]
    fn reconciles_sibling_colors_and_buzz_reprints_by_card_number() {
        let make_card = |pid: i64, cn: &str, ct: &str, col: &str, bl: &str| CardRecord {
            product_id: pid,
            group_id: 1,
            edition_name: "Test".into(),
            edition_abbr: "TST".into(),
            name: format!("Card {cn}"),
            clean_name: format!("Card {cn}"),
            image_url: String::new(),
            url: String::new(),
            item_category: "card".into(),
            card_number: cn.into(),
            rarity: "UR".into(),
            rarity_name: "Ultra Rare".into(),
            card_type: ct.into(),
            subtype: String::new(),
            color: col.into(),
            bloom_level: bl.into(),
            hp: Some(150),
            life: None,
            baton_pass: "1".into(),
            tags: String::new(),
            oshi_skill: String::new(),
            sp_oshi_skill: String::new(),
            keyword_text: String::new(),
            arts1: "[WWN] Test (100)".into(),
            arts2: String::new(),
            special_rules: String::new(),
            description_text: String::new(),
            effect_text: String::new(),
            raw_description: String::new(),
            market_price: None,
            low_price: None,
            mid_price: None,
            high_price: None,
            direct_low_price: None,
            foil_market_price: None,
            foil_low_price: None,
            price_subtype: "Normal".into(),
            sanitized_flag: false,
            had_comma_or_html: false,
            modified_on: String::new(),
        };

        let mut unlimited_src = make_card(10, "hBP01-048", "Holomem", "Green", "Debut");
        unlimited_src.effect_text = "Arts 1: [N] Test (20)\n\nSpecial Rules: [Extra] You may include any number of this holomem in the deck".into();
        let unlimited_reprint = make_card(11, "hBP01-048", "Holomem", "Green", "Debut");
        let mut list = vec![
            make_card(1, "hBP03-014", "Holomem", "White", "2nd"),
            make_card(2, "hBP03-014", "Holomem", "White", "2nd"),
            make_card(3, "hBP03-014", "Holomem", "Yellow", "2nd"),
            make_card(4, "hBP01-071", "Buzz Holomem", "Red", "1st"),
            make_card(5, "hBP01-071", "Holomem", "Colorless", "1st"),
            make_card(6, "hBP06-027", "Holomem", "Green", ""),
            make_card(7, "hBP06-084", "Holomem", "Colorless", ""),
            make_card(8, "hSD11-007", "Holomem", "Blue", ""),
            make_card(9, "hSD11-009", "Holomem", "Blue", ""),
            unlimited_src,
            unlimited_reprint,
        ];
        reconcile_cards_by_number(&mut list);
        assert_eq!(list[2].color, "White");
        assert_eq!(list[4].card_type, "Buzz Holomem");
        assert_eq!(list[4].color, "Red");
        assert_eq!(list[5].bloom_level, "2nd");
        assert_eq!(list[6].bloom_level, "Spot");
        assert_eq!(list[7].bloom_level, "Debut");
        assert_eq!(list[8].bloom_level, "2nd");
        assert!(list[10].effect_text.to_lowercase().contains("you may include any number"));
        assert!(list[10].sanitized_flag);
    }

    #[test]
    fn reconciles_missing_tags_and_support_subtypes_across_sets() {
        let base_template = |pid: i64, name: &str, cn: &str, ct: &str, bl: &str| CardRecord {
            product_id: pid,
            group_id: 1,
            edition_name: "Test".into(),
            edition_abbr: "TST".into(),
            name: name.into(),
            clean_name: name.into(),
            image_url: String::new(),
            url: String::new(),
            item_category: "card".into(),
            card_number: cn.into(),
            rarity: "RR".into(),
            rarity_name: "Double Rare".into(),
            card_type: ct.into(),
            subtype: String::new(),
            color: "Green".into(),
            bloom_level: bl.into(),
            hp: Some(200),
            life: None,
            baton_pass: "1".into(),
            tags: String::new(),
            oshi_skill: String::new(),
            sp_oshi_skill: String::new(),
            keyword_text: String::new(),
            arts1: String::new(),
            arts2: String::new(),
            special_rules: String::new(),
            description_text: String::new(),
            effect_text: String::new(),
            raw_description: String::new(),
            market_price: None,
            low_price: None,
            mid_price: None,
            high_price: None,
            direct_low_price: None,
            foil_market_price: None,
            foil_low_price: None,
            price_subtype: "Normal".into(),
            sanitized_flag: false,
            had_comma_or_html: false,
            modified_on: String::new(),
        };

        let mut iroha_src = base_template(1, "Kazama Iroha (C) (hSD06-002)", "hSD06-002", "Holomem", "Debut");
        iroha_src.tags = "#JP;#holoX".into();

        let iroha_2nd_hbp06 = base_template(2, "Kazama Iroha (UR)", "hBP06-027", "Holomem", "2nd");

        let mut bae_src = base_template(3, "Hakos Baelz (S) (hBP01-073)", "hBP01-073", "Holomem", "1st");
        bae_src.tags = "#EN;#Promise;#Kemomimi".into();

        let bae_2nd_hbp06 = base_template(4, "Hakos Baelz (UR)", "hBP06-045", "Holomem", "2nd");
        let ai_koyori = base_template(5, "AI Koyori (C)", "hBP06-084", "Holomem", "Spot");
        let riona = base_template(6, "Isaki Riona (C)", "hBP06-015", "Holomem", "Debut");

        let mut stadium = base_template(7, "Cute Stadium Jacket (C)", "hBP06-097", "Support", "");
        stadium.effect_text = "The holomem this tool is attached to gets +30 HP.".into();

        let mut lui_lim = base_template(8, "Yamada Lui the 54th (U)", "hBP06-093", "Support", "");
        lui_lim.effect_text = "LIMITED: Usable only 1 per turn.\nReveal 2 holomem with [#holoX]...".into();

        let mut records = vec![
            iroha_src,
            iroha_2nd_hbp06,
            bae_src,
            bae_2nd_hbp06,
            ai_koyori,
            riona,
            stadium,
            lui_lim,
        ];
        reconcile_cards_by_number(&mut records);

        assert_eq!(records[1].tags, "#JP;#holoX");
        assert_eq!(records[3].tags, "#EN;#Promise;#Kemomimi");
        assert_eq!(records[4].tags, "#JP;#holoX;#Kemomimi");
        assert_eq!(records[5].tags, "#DEV_IS;#FLOW GLOW");
        assert_eq!(records[6].tags, "#Buzz Merch");
        assert_eq!(records[6].subtype, "Tool");
        assert_eq!(records[7].subtype, "Event");
    }

    #[test]
    fn reconciles_oshi_stage_skills_and_linebreaks_with_canonical_order() {
        let make_oshi = |pid: i64, cn: &str, oshi_sk: &str, sp_sk: &str, eff: &str| CardRecord {
            product_id: pid,
            group_id: 1,
            edition_name: "Test".into(),
            edition_abbr: "TST".into(),
            name: format!("Oshi {cn}"),
            clean_name: format!("Oshi {cn}"),
            image_url: String::new(),
            url: String::new(),
            item_category: "card".into(),
            card_number: cn.into(),
            rarity: "OSR".into(),
            rarity_name: "Oshi Super Rare".into(),
            card_type: "Oshi Holomem".into(),
            subtype: String::new(),
            color: "White".into(),
            bloom_level: String::new(),
            hp: None,
            life: Some(5),
            baton_pass: String::new(),
            tags: String::new(),
            oshi_skill: oshi_sk.into(),
            sp_oshi_skill: sp_sk.into(),
            keyword_text: String::new(),
            arts1: String::new(),
            arts2: String::new(),
            special_rules: String::new(),
            description_text: String::new(),
            effect_text: eff.into(),
            raw_description: String::new(),
            market_price: None,
            low_price: None,
            mid_price: None,
            high_price: None,
            direct_low_price: None,
            foil_market_price: None,
            foil_low_price: None,
            price_subtype: "Normal".into(),
            sanitized_flag: false,
            had_comma_or_html: false,
            modified_on: String::new(),
        };

        let mut list = vec![
            make_oshi(1, "hEB01-001", "Skill A\n[1/Turn] Draw 1.", "", "Oshi Skill: Skill A\n[1/Turn] Draw 1."),
            make_oshi(2, "hEB01-002", "Skill B\n[1/Turn] Deal 50.", "", "Oshi Skill: Skill B\n[1/Turn] Deal 50."),
            make_oshi(3, "hEB01-003", "Skill C\n[1/Turn] Reveal.", "", "Oshi Skill: Skill C\n[1/Turn] Reveal."),
            make_oshi(4, "hBP07-001", "Skill D\n[1/Turn] Arts+100.", "", "Oshi Skill: Skill D\n[1/Turn] Arts+100."),
            make_oshi(5, "hBP07-004", "Skill E\n[1/Turn] Return.", "", "Oshi Skill: Skill E\n[1/Turn] Return."),
            make_oshi(6, "hBP07-006", "Skill F\n[1/Turn] Search.", "", "Oshi Skill: Skill F\n[1/Turn] Search."),
            // Native upstream Oshi Stage Skill must not be overwritten
            make_oshi(
                7,
                "hBP07-001",
                "Skill D\n[1/Turn] Arts+100.",
                "",
                "Oshi Stage Skill: Native Title\nNative body.\n\nOshi Skill: Skill D\n[1/Turn] Arts+100.",
            ),
            // Single-line [1/Turn] and [1/Game]
            make_oshi(
                8,
                "hYS01-001",
                "[holo Power: -2] White Baton [1/Turn] Buff.",
                "[holo Power: -1] Quick Guard [1/Game] Prevent.",
                "Oshi Skill: [holo Power: -2] White Baton [1/Turn] Buff.\n\nSP Oshi Skill: [holo Power: -1] Quick Guard [1/Game] Prevent.",
            ),
            make_oshi(
                9,
                "hSD01-002",
                "[holo Power: -3] A Map [1/Turn] Declare.",
                "[holo Power: -3] A Mic [1/Game] Cheers.",
                "Oshi Skill: [holo Power: -3] A Map [1/Turn] Declare.\n\nSP Oshi Skill: [holo Power: -3] A Mic [1/Game] Cheers.",
            ),
        ];

        reconcile_cards_by_number(&mut list);
        let once = list.iter().map(|c| c.effect_text.clone()).collect::<Vec<_>>();
        // Run twice to verify idempotency
        reconcile_cards_by_number(&mut list);
        let twice = list.iter().map(|c| c.effect_text.clone()).collect::<Vec<_>>();
        assert_eq!(once, twice);

        for c in &list[0..6] {
            assert!(c.effect_text.starts_with("Oshi Stage Skill: "), "{}", c.card_number);
            let headers: Vec<&str> = c
                .effect_text
                .split("\n\n")
                .map(|s| s.split(':').next().unwrap_or(""))
                .collect();
            assert_eq!(headers, vec!["Oshi Stage Skill", "Oshi Skill"]);
            assert!(c.sanitized_flag);
        }
        assert!(list[0].effect_text.contains("Seaside Venus\n"));
        assert!(list[1].effect_text.contains("Return of the Seductress\n"));
        assert!(list[2].effect_text.contains("\"Koyo Color Observation\"-- Assistants Only\n"));
        assert!(list[3].effect_text.contains("Hoof, Hoof, Live\n"));
        assert!(list[4].effect_text.contains("Haachama Now\n"));
        assert!(list[5].effect_text.contains("ETERNiTY FRONTiER\n"));

        // Native preserved
        assert!(list[6].effect_text.starts_with("Oshi Stage Skill: Native Title\nNative body."));
        assert_eq!(list[6].effect_text.matches("Oshi Stage Skill:").count(), 1);
        assert!(!list[6].sanitized_flag);

        // Single-line normalized
        assert_eq!(list[7].oshi_skill, "[holo Power: -2] White Baton\n[1/Turn] Buff.");
        assert_eq!(list[7].sp_oshi_skill, "[holo Power: -1] Quick Guard\n[1/Game] Prevent.");
        assert!(list[7].effect_text.contains("White Baton\n[1/Turn] Buff."));
        assert!(list[7].effect_text.contains("Quick Guard\n[1/Game] Prevent."));
        assert_eq!(list[8].oshi_skill, "[holo Power: -3] A Map\n[1/Turn] Declare.");
        assert_eq!(list[8].sp_oshi_skill, "[holo Power: -3] A Mic\n[1/Game] Cheers.");
        assert!(list[7].sanitized_flag && list[8].sanitized_flag);
    }
}
