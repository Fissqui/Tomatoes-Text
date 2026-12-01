"""Lettres mathématiques (𝒜 ℬ 𝒞, ℝ ℕ, 𝔄, 𝐀…) pour toutes les polices du texte.

Les polices intégrées n'ont pas ces lettres. On garde celles de STIX Two Math (licence SIL OFL 1.1,
paquet npm @fontsource/stix-two-math) dans fonts/stix-two-math-lettres.woff2, puis on écrit, pour
chaque famille, des @font-face limitées à ces lettres (unicode-range) et de mêmes graisses que les
siennes : Chromium n'associe que des faces de mêmes graisses (une face 100-900 ne complète pas une
famille déclarée en 200-900).
- fonts/maths.css : écran (graisses de fonts.css) ;
- fonts/maths-impression.css : PDF (graisses fixes de fonts-impression.css).
« Tomatoes Maths » sert aussi après les autres polices (theme.js, cssFont). Les polices KaTeX des
équations (MathLive) les reçoivent aussi, de mêmes graisses que celles de mathlive-fonts.css.

Usage : python3 scripts/polices-maths.py [stix-two-math-latin-400-normal.woff2]
(sans argument, seuls les deux fichiers CSS sont réécrits ; fonttools et brotli pour la police)
"""
import os
import re
import sys

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'renderer', 'fonts')
FILE = 'stix-two-math-lettres.woff2'
UNICODES = 'U+1D400-1D7FF,U+2100-214F,U+2202,U+2207'
RANGE = ('U+1D400-1D7FF,U+2102,U+2107,U+210A-2113,U+2115,U+2118-211D,U+2124,U+2128,U+212C-212D,'
         'U+212F-2131,U+2133-2134,U+2145-2149')
HEAD = ('/* Lettres mathématiques : STIX Two Math, pour toutes les polices du texte '
        '(fichier écrit par scripts/polices-maths.py). */\n')


def faces(css_file):
    """(famille, style, graisse) de chaque @font-face du fichier, sans doublons, dans l'ordre."""
    css = open(os.path.join(ROOT, css_file), encoding='utf-8').read()
    out = []
    for block in re.findall(r'@font-face\s*{([^}]*)}', css):
        name = re.search(r"font-family:\s*'([^']+)'", block).group(1)
        style = re.search(r'font-style:\s*(\w+)', block).group(1)
        weight = re.search(r'font-weight:\s*([\d ]+);', block).group(1).strip()
        if (name, style, weight) not in out:
            out.append((name, style, weight))
    return out


def write(target, entries):
    rules = [HEAD]
    for name, style, weight in [('Tomatoes Maths', 'normal', '100 900'), ('Tomatoes Maths', 'italic', '100 900')] + entries:
        rules.append(f"@font-face {{ font-family: '{name}'; font-style: {style}; font-weight: {weight}; font-display: swap; "
                     f"src: url(./{FILE}) format('woff2'); unicode-range: {RANGE}; }}\n")
    open(os.path.join(ROOT, target), 'w', encoding='utf-8').write(''.join(rules))


if len(sys.argv) > 1:
    from fontTools import subset
    subset.main([sys.argv[1], f'--unicodes={UNICODES}', '--flavor=woff2', "--layout-features=*",
                 f'--output-file={os.path.join(ROOT, FILE)}'])
KATEX = [('KaTeX_Main', 'normal', '400'), ('KaTeX_Main', 'normal', '700'), ('KaTeX_Main', 'italic', '400'),
         ('KaTeX_Main', 'italic', '700'), ('KaTeX_Math', 'italic', '400'), ('KaTeX_Math', 'italic', '700')]
write('maths.css', faces('fonts.css') + KATEX)
write('maths-impression.css', faces('fonts-impression.css') + KATEX)
print('maths.css, maths-impression.css écrits')
