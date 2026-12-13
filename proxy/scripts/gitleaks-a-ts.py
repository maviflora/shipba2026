# Rewrites Go/RE2 regex with (?i) / (?i:...) / (?-i:...) into flag-free JS regex by expanding letter case.
import re
def fold_class(body):
    # body: contents inside [...] (without brackets). add other-case for letters and ranges a-z / A-Z
    out=''; i=0; extra=''
    while i<len(body):
        c=body[i]
        if c=='\\':
            out+=body[i:i+2]; i+=2; continue
        if i+2<len(body) and body[i+1]=='-' and body[i+2]!=']' and body[i+2]!='\\':
            a,b=c,body[i+2]; out+=body[i:i+3]
            if a.isalpha() and b.isalpha() and a.islower()==b.islower():
                extra+=(a.swapcase()+'-'+b.swapcase())
            i+=3; continue
        out+=c
        if c.isalpha(): extra+=c.swapcase()
        i+=1
    return extra+out
def convert(rx, ci=False):
    rx = rx.replace('(?s:.)', '[\\s\\S]')
    out=[]; i=0; stack=[]  # stack of saved ci values per group
    while i<len(rx):
        c=rx[i]
        if c=='\\':
            esc=rx[i:i+2]
            if esc in ('\\z',): esc='$'
            if esc=='\\A': esc='^'
            if rx[i+1]=='x' and rx[i+2]!='{': esc=rx[i:i+4]; i+=2
            out.append(esc); i+=2; continue
        if c=='[':
            j=i+1
            if j<len(rx) and rx[j]=='^': j+=1
            if j<len(rx) and rx[j]==']': j+=1
            while rx[j]!=']':
                j+= 2 if rx[j]=='\\' else 1
            body=rx[i+1:j]
            neg = body.startswith('^')
            if neg: body=body[1:]
            if ci: body=fold_class(body)
            out.append('['+('^' if neg else '')+body+']'); i=j+1; continue
        if rx.startswith('(?i)',i): ci=True; i+=4; continue
        if rx.startswith('(?-i)',i): ci=False; i+=5; continue
        m=re.match(r'\(\?(-?)i:',rx[i:])
        if m:
            stack.append(ci); ci = m.group(1)!='-'; out.append('(?:'); i+=m.end(); continue
        if c=='(':
            stack.append(ci)
            m2=re.match(r'\(\?P?<(\w+)>',rx[i:])
            if m2: out.append('(?<'+m2.group(1)+'>'); i+=m2.end(); continue
            if rx.startswith('(?:',i): out.append('(?:'); i+=3; continue
            out.append('('); i+=1; continue
        if c==')':
            ci=stack.pop() if stack else ci; out.append(')'); i+=1; continue
        if ci and c.isalpha():
            # don't touch quantifier braces content (digits only) ; letters outside classes
            out.append('['+c.lower()+c.upper()+']'); i+=1; continue
        out.append(c); i+=1
    return ''.join(out)


if __name__ == '__main__':
    # Uso: python3 scripts/gitleaks-a-ts.py gitleaks.toml > rules/gitleaks.ts
    import json, sys, tomllib
    rules = tomllib.load(open(sys.argv[1], 'rb'))['rules']
    print('// Generado desde las reglas de gitleaks (https://github.com/gitleaks/gitleaks, licencia MIT).')
    print('// No editar a mano: correr `python3 scripts/gitleaks-a-ts.py gitleaks.toml > rules/gitleaks.ts`.')
    print('// Las expresiones se pasaron a JavaScript: las partes sin mayúsculas/minúsculas se expandieron.')
    print("import type { SecretRule } from './tipos'\n")
    print('export const GITLEAKS: SecretRule[] = [')
    for r in rules:
        if not r.get('regex'): continue
        o = {'id': r['id'], 'regex': convert(r['regex'])}
        if r.get('keywords'): o['keywords'] = [k.lower() for k in r['keywords']]
        if r.get('entropy'): o['entropy'] = r['entropy']
        if r.get('secretGroup'): o['secretGroup'] = r['secretGroup']
        print('  ' + json.dumps(o, ensure_ascii=False) + ',')
    print(']')
