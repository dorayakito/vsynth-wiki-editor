// node teste.js
const assert = require('assert');
const W = require('./wiki.js');

const e = W.estadoVazio();
e.info.nome = 'Teste';
e.info.ilustradores = 'Ana\nBia';
e.produto.bancos.push({ nome: 'CV', plataforma: 'UTAU', categoria: 'padrao', detalhes: 'x' },
    { nome: 'AI', plataforma: 'DiffSinger', categoria: 'padrao', detalhes: 'y' });
e.categorias = ['Bancos de voz'];
const nova = W.montar(e);
assert(nova.includes('|ilustrador=Ana<br>Bia'));
assert(!nova.includes('ilustradores='));
assert(nova.includes('====DiffSinger===='));
assert.strictEqual(W.ler(nova).estado.produto.bancos[1].plataforma, 'DiffSinger');

const pagina = `{{Verificado}}{{Character_info
|name=X
|altura=1m
|nascimento=ontem
}}

Texto [[A|b]].

== Seção própria ==
{| class="wikitable"
|-
| célula
|}

==Exemplos de uso==
<tabber>
|-|UTAU=
{{Music Info
|title=<small>Y</small>
|links={{external|yt-ico|abcdefghijk|Oficial}}
}}
{{clr}}
</tabber>

[[Categoria:UTAU]]
`;
const { estado, doc } = W.ler(pagina);
assert.strictEqual(W.montar(estado, doc), pagina, 'sem edição, nada muda');
assert.strictEqual(estado.exemplos[0].aba, 'UTAU');
estado.info.altura = '2m';
const editada = W.montar(estado, doc);
assert(editada.includes('|altura=2m') && editada.includes('|nascimento=ontem'));
assert.strictEqual(editada.slice(editada.indexOf('\n\nTexto')), pagina.slice(pagina.indexOf('\n\nTexto')), 'o resto fica igual');

console.log('ok');
