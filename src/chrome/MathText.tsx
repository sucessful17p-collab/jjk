import React, { createElement, type ReactNode } from 'react';

function readGroup(source: string, start: number): { value: string; end: number } | null {
  if (source[start] !== '{') return null;
  let depth = 0;
  for (let index = start; index < source.length; index++) {
    if (source[index] === '{') depth++;
    if (source[index] === '}' && --depth === 0) return { value: source.slice(start + 1, index), end: index + 1 };
  }
  return null;
}

const greek: Record<string, string> = { alpha: 'α', beta: 'β', gamma: 'γ', delta: 'δ', theta: 'θ', lambda: 'λ', mu: 'μ', pi: 'π', sigma: 'σ', omega: 'ω', Delta: 'Δ', Sigma: 'Σ', infty: '∞', times: '×', cdot: '·', le: '≤', ge: '≥', neq: '≠', pm: '±', rightarrow: '→' };

function parseTex(source: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  let index = 0;
  while (index < source.length) {
    const rest = source.slice(index);
    const command = rest.match(/^\\([A-Za-z]+)/);
    if (command) {
      const name = command[1]!;
      index += command[0].length;
      if (name === 'frac' || name === 'sqrt') {
        const first = readGroup(source, index);
        if (first) {
          index = first.end;
          if (name === 'frac') {
            const second = readGroup(source, index);
            if (second) {
              index = second.end;
              nodes.push(createElement('mfrac', { key: `m${index}` },
                createElement('mrow', null, ...parseTex(first.value)),
                createElement('mrow', null, ...parseTex(second.value))));
              continue;
            }
          } else { nodes.push(createElement('msqrt', { key: `m${index}` }, createElement('mrow', null, ...parseTex(first.value)))); continue; }
        }
      }
      nodes.push(createElement('mi', { key: `g${index}` }, greek[name] || name));
      continue;
    }
    if (source[index] === '^' || source[index] === '_') {
      const operator = source[index++];
      const group = readGroup(source, index);
      let value: ReactNode[];
      if (group) { value = parseTex(group.value); index = group.end; }
      else { value = [createElement('mi', { key: `s${index}` }, source[index] || '')]; index++; }
      const base = nodes.pop() || createElement('mi', { key: `b${index}` }, '?');
      const tag = operator === '^' ? 'msup' : 'msub';
      nodes.push(createElement(tag, { key: `p${index}` }, base, createElement('mrow', null, ...value)));
      continue;
    }
    const token = rest.match(/^(?:\d+(?:\.\d+)?|[A-Za-z]+|\s+|.)/s)?.[0] || source[index]!;
    index += token.length;
    if (/^\s+$/.test(token)) nodes.push(createElement('mspace', { key: `w${index}`, width: '0.25em' }));
    else if (/^\d/.test(token)) nodes.push(createElement('mn', { key: `n${index}` }, token));
    else if (/^[A-Za-z]+$/.test(token)) nodes.push(createElement('mi', { key: `i${index}` }, token));
    else nodes.push(createElement('mo', { key: `o${index}` }, token));
  }
  return nodes;
}

/** Small safe MathML display for common inline TeX emitted by Study Coach. */
export function MathText({ text }: { text: string }) {
  const parts = text.split(/(\$[^$]+\$|\\\([^\)]+\\\))/g);
  return <>{parts.map((part, index) => {
    const isMath = (part.startsWith('$') && part.endsWith('$')) || (part.startsWith('\\(') && part.endsWith('\\)'));
    if (!isMath) return <React.Fragment key={index}>{part}</React.Fragment>;
    const expression = part.startsWith('$') ? part.slice(1, -1) : part.slice(2, -2);
    return createElement('math', { key: index, display: 'inline', xmlns: 'http://www.w3.org/1998/Math/MathML', className: 'math-inline' }, createElement('mrow', null, ...parseTex(expression)));
  })}</>;
}
