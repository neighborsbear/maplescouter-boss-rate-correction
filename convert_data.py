import re
import sys
from pathlib import Path


def parse_uk_value(text: str) -> int:
    cleaned = text.replace(",", "").strip()
    jo_match = re.search(r"(\d+)\s*조", cleaned)
    uk_match = re.search(r"(\d+)\s*억", cleaned)

    jo = int(jo_match.group(1)) if jo_match else 0
    uk = int(uk_match.group(1)) if uk_match else 0
    return jo * 10000 + uk


def parse_rate_value(text: str) -> float:
    match = re.search(r"([\d.]+)", text.strip())
    return float(match.group(1)) if match else 0.0


def parse_txt_to_tiers(txt_content: str) -> dict:
    tiers = {}
    lines = [line.strip() for line in txt_content.splitlines() if line.strip()]

    tier_blocks = []
    temp_tier = None
    temp_lines = []

    for line in lines:
        if re.fullmatch(r"\d+만", line):
            if temp_tier is not None:
                tier_blocks.append((temp_tier, "\n".join(temp_lines)))
            temp_tier = line
            temp_lines = []
        else:
            temp_lines.append(line)

    if temp_tier is not None:
        tier_blocks.append((temp_tier, "\n".join(temp_lines)))

    row_pattern = re.compile(
        r"(?:^|\n)(\d+)\s*\n?\s*([^\t\n]+?)\s+"
        r"((?:\d+\s*조\s*)?\d+\s*억)\s+"
        r"([\d.]+%)",
        re.MULTILINE,
    )

    for tier_name, block_text in tier_blocks:
        tier_dict = {}
        cleaned_block = re.sub(
            r"순위\s+직업\s+Q3\s+배율\s+최대값\s+평균\s+중앙값\s+Q1\s+표본",
            "",
            block_text,
        )

        for match in row_pattern.finditer(cleaned_block):
            job_name = match.group(2).strip()
            q3_val = parse_uk_value(match.group(3))
            rate_val = parse_rate_value(match.group(4))
            tier_dict[job_name] = {
                "q3": q3_val,
                "rate": rate_val,
            }

        tiers[tier_name] = tier_dict

    return tiers


def detect_var_name(txt_path: Path, content: str) -> str:
    if "6기" in txt_path.stem or "6기" in content[:100]:
        return "season6Data"
    return "season5Data"


def format_as_js(tiers: dict, var_name: str) -> str:
    lines = [f"const {var_name} = {{"]
    tier_keys = list(tiers.keys())

    for t_idx, tier_name in enumerate(tier_keys):
        jobs = tiers[tier_name]
        lines.append(f'  "{tier_name}": {{')
        job_items = list(jobs.items())

        for j_idx, (job_name, vals) in enumerate(job_items):
            comma = "," if j_idx < len(job_items) - 1 else ""
            lines.append(
                f'    "{job_name}": {{ q3: {vals["q3"]}, rate: {vals["rate"]:.2f} }}{comma}'
            )

        tier_comma = "," if t_idx < len(tier_keys) - 1 else ""
        lines.append(f"  }}{tier_comma}")

    lines.append("};")
    return "\n".join(lines) + "\n"


def process_single_file(txt_path: Path, output_dir: Path) -> None:
    content = txt_path.read_text(encoding="utf-8")
    tiers = parse_txt_to_tiers(content)
    var_name = detect_var_name(txt_path, content)
    js_code = format_as_js(tiers, var_name=var_name)

    out_file = output_dir / f"{txt_path.stem}.js"
    out_file.write_text(js_code, encoding="utf-8")

    summary = ", ".join(f"{k}: {len(v)}명" for k, v in tiers.items())
    print(f"[완료] {txt_path.name} ({var_name}) -> {out_file} ({summary})")


def main() -> None:
    script_dir = Path(__file__).resolve().parent
    output_dir = script_dir / "output"
    output_dir.mkdir(parents=True, exist_ok=True)

    # 드래그 앤 드롭으로 전달된 파일 인자(sys.argv[1:]) 처리
    dropped_files = [Path(arg) for arg in sys.argv[1:] if Path(arg).is_file()]

    if not dropped_files:
        print("변환할 .txt 파일을 convert_data.py 위로 드래그 앤 드롭하세요.")
        input("엔터를 누르면 종료합니다...")
        return

    for file_path in dropped_files:
        try:
            process_single_file(file_path, output_dir)
        except Exception as e:
            print(f"[오류] {file_path.name}: {e}")

    input("처리가 끝났습니다. 엔터를 누르면 종료합니다...")


if __name__ == "__main__":
    main()