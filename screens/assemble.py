# The page: page.html with style.css and the pieces of the script in order. Each piece is the code that runs: since beta 1.24 (1/12/2026)
# there is no old page cut by line numbers and no replacement pass on top of it (they were folded in, the built page byte for byte the same).
import os, re
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
R = os.path.dirname(HERE.rstrip('/')) + '/src/'
# base.js: state, storage, PIN hash; icons.js; then the screens, one file for each group, as before
ORDER = ['base.js', 'icons.js', 'a.js', 'c.js', 'd.js', 'e.js', 'f.js', 'g.js', 'h.js', 'i.js', 'j.js', 'k.js', 'l.js', 'm.js', 'n.js', 'o.js', 'home.js', 'pantry.js', 'gift.js', 'fin.js', 'places.js', 'look.js', 'bridge.js', 'open.js', 'comments.js']
def piece(f):
    t = open(HERE + f).read()
    return t[:-1] if t.endswith('\n') else t
# beta 1.70: the pieces share one scope, so a function written in two pieces takes the place of the first one without a word. Stop there
seen = {}
for f in ORDER:
    for name in re.findall(r'(?m)^(?:function|var|let|const)\s+([A-Za-z_$][\w$]*)', piece(f)):
        assert name not in seen, '%s is declared in %s and in %s' % (name, seen[name], f)
        seen[name] = f
page = open(HERE + 'page.html').read()
assert page.count('<!--STYLE-->') == 1 and page.count('<!--SCRIPT-->') == 1
page = page.replace('<!--STYLE-->', piece('style.css'), 1).replace('<!--SCRIPT-->', '\n'.join(piece(f) for f in ORDER), 1)
open(R + 'index.html', 'w').write(page)
print('lines', page.count('\n') + 1)
