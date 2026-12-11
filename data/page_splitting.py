import re


PAGE_SIZE = 6000


def split_pages(text, size=PAGE_SIZE):
    pages, current = [], ""
    for paragraph in (part.strip() for part in re.split(r"\n+", text)):
        if not paragraph:
            continue
        while len(paragraph) > size * 2:
            cut = paragraph.rfind(" ", 0, size)
            cut = cut if cut > 0 else size
            if current:
                pages.append(current)
                current = ""
            pages.append(paragraph[:cut])
            paragraph = paragraph[cut:].strip()
        if current and len(current) + len(paragraph) > size:
            pages.append(current)
            current = paragraph
        else:
            current = f"{current}\n{paragraph}" if current else paragraph
    if current:
        pages.append(current)
    return pages
