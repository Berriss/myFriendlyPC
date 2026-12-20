"""Create synthetic PNG/JPEG examples only, with independent number glyphs."""
import argparse
import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
REFS = json.loads((ROOT / "static/data/capture_pilot_refs.json").read_text())["references"]
DIGITS = ["111101101101111","010110010010111","111001111100111","111001111001111",
          "101101111001001","111100111001111","111100111101111","111001001001001",
          "111101111101111","111101111001111"]
SLOTS = [(30,65), (30,285), (200,285), (370,285), (540,285), (30,505)]


def generate(region, out, ambiguous=False):
    art_keys = ["Oshi mock", "Retro mock 1", "Nodoka mock 2", "Enemy mock 1", None, "Cheer mock"] if region == "en" else [
        "Oshi mock JP", "Retro mock JP 2", "Nodoka mock JP 3", "Enemy mock JP 2", None, "Cheer mock JP"]
    quantities = [1,4,3,2,1,20]
    img = Image.new("RGB", (720,720), "#18232f")
    draw = ImageDraw.Draw(img)
    font = ImageFont.load_default()
    for label, y in [("OSHI",40),("MAIN",260),("CHEER",480)]:
        draw.text((30,y),label,fill="white",font=font)
    draw.text((30,12),"SYNTHETIC TEST GRID - "+region.upper()+" - NOT AN OFFICIAL SCREENSHOT",fill="white",font=font)
    for idx, ((x,y), key, quantity) in enumerate(zip(SLOTS,art_keys,quantities)):
        ref = next((r for r in REFS if r["region"]==region and r["artKey"]==key),None)
        colors = ref["rgb"] if ref else [[10,10,10]]*36
        for n,color in enumerate(colors):
            x1=x+(n%6)*18
            y1=y+(n//6)*18
            draw.rectangle((x1,y1,x1+17,y1+17),fill=tuple(color))
        draw.rectangle((x+112,y+12,x+145,y+40),fill="white")
        for k,digit in enumerate(f"{quantity:02}"):
            pattern = DIGITS[int(digit)]
            # The second digit of slot 4 is exactly between synthetic 2 and 3.
            if ambiguous and idx == 3 and k == 1:
                pattern = "111001111000111"
            for j,bit in enumerate(pattern):
                if bit=="1":
                    a=x+114+k*16+(j%3)*4
                    b=y+15+(j//3)*4
                    draw.rectangle((a,b,a+3,b+3),fill="black")
        draw.text((x,y+112),ref["code"] if ref else "UNKNOWN",fill="white",font=font)
        draw.text((x,y+126),str(quantity)+" copies",fill="white",font=font)
    suffix = "-ambiguous" if ambiguous else ""
    img.save(out / f"fixture-{region}{suffix}.png")
    if not ambiguous:
        img.resize((900,900),Image.Resampling.BILINEAR).save(out / f"fixture-{region}.jpg",quality=85)
        img.resize((360,360),Image.Resampling.BILINEAR).save(out / f"fixture-{region}-small.jpg",quality=65)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    out=parser.parse_args().output
    out.mkdir(parents=True,exist_ok=True)
    for region in ("en","jp"):
        generate(region,out)
    generate("en",out,ambiguous=True)
