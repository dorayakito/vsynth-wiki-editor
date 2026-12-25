// Cartão em SVG com as informações da página. Sem DOM, devolve o SVG como texto.
(function (root) {
'use strict';

const L = 420;           // largura do cartão
const M = 16;            // margem
const CHAR = 0.6;        // largura de um caractere monoespaçado, em relação ao corpo da fonte

const xml = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// Tira a marcação da wiki, deixando só o que se lê.
function limpar(s) {
    return String(s || '')
        .replace(/<!--[\s\S]*?-->|<ref[^>]*\/>|<ref[^>]*>[\s\S]*?<\/ref>|\{\{[^{}]*\}\}/g, '')
        .replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '')
        .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, '$1')
        .replace(/\[https?:\/\/\S+[ \t]+([^\]]*)\]/g, '$1').replace(/\[(https?:\/\/\S+)\]/g, '$1')
        .replace(/'{2,}/g, '')
        .replace(/^[*#:]\s*/gm, '• ')
        .trim();
}

function quebrar(texto, colunas) {
    const linhas = [];
    for (const paragrafo of texto.split('\n')) {
        let atual = '';
        for (let palavra of paragrafo.split(/\s+/).filter(Boolean)) {
            if (atual && atual.length + 1 + palavra.length > colunas) { linhas.push(atual); atual = ''; }
            while (palavra.length > colunas) { linhas.push(palavra.slice(0, colunas)); palavra = palavra.slice(colunas); }
            atual += (atual ? ' ' : '') + palavra;
        }
        if (atual) linhas.push(atual);
    }
    return linhas;
}

// Nomes das abas "|-|Nome=" que abrem uma caixa de banco de voz.
function bancosNoCodigo(codigo) {
    return [...String(codigo || '').matchAll(/^[ \t]*\|-\|([^\n]*?)=\s*\{\{\s*Product[ _]Information/gmi)].map(m => limpar(m[1])).filter(Boolean);
}

// Converte o CSS da Predefinição:Vcolor em preenchimento SVG.
function tema(css) {
    const fundo = (css || '').match(/background:\s*([^;]+)/);
    const letra = (css || '').match(/(?:^|;)\s*color:\s*([^;]+)/);
    const cores = fundo ? fundo[1].match(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|\b(?!linear|gradient|to|top|left|right|bottom|deg)[a-z]+\b/gi) : null;
    return {
        cores: cores && cores.length ? cores : ['#ae3974'],
        letra: letra ? letra[1].trim() : '#ffffff'
    };
}

/**
 * estado: o mesmo de wiki.js; cores: o objeto CORES; imagem: endereço da arte principal (ou '').
 */
function previaSVG(estado, cores, imagem, codigo) {
    const i = estado.info;
    const t = tema(cores[i.theme]);
    const partes = [];
    let y = 0;

    const texto = (s, x, yy, { tam = 12, cor = '#e0e0e6', peso, meio } = {}) =>
        partes.push(`<text x="${x}" y="${yy}" font-size="${tam}" fill="${xml(cor)}"${peso ? ` font-weight="${peso}"` : ''}${meio ? ' text-anchor="middle"' : ''}>${xml(s)}</text>`);
    const faixa = (altura, fill) => partes.push(`<rect x="0" y="${y}" width="${L}" height="${altura}" fill="${xml(fill)}"/>`);

    const paragrafo = (s, { x = M, max, tam = 12, cor, largura = L - M * 2 } = {}) => {
        let linhas = quebrar(limpar(s), Math.floor(largura / (tam * CHAR)));
        if (max && linhas.length > max) linhas = [...linhas.slice(0, max - 1), linhas[max - 1].slice(0, -1) + '…'];
        for (const l of linhas) { y += tam * 1.45; texto(l, x, y, { tam, cor }); }
    };
    const titulo = s => {
        y += 14;
        faixa(24, 'url(#tema)');
        texto(s, L / 2, y + 16, { cor: t.letra, peso: 700, meio: true });
        y += 28;
    };
    const dados = lista => {
        for (const [rotulo, valor] of lista) {
            if (!limpar(valor)) continue;
            const antes = y;
            paragrafo(valor, { x: 150, largura: L - 150 - M });
            texto(rotulo, M, antes + 17.4, { peso: 700, cor: '#a0a0b0' });
            y += 6;
        }
    };

    // cabeçalho
    const nome = limpar(i.nome).replace(/\n/g, ' ') || 'Sem nome';
    const nomes = quebrar(nome, Math.floor((L - M * 2) / (20 * CHAR)));
    const jp = limpar(i.nomeJp).replace(/\n/g, ' ');
    const alturaTopo = 16 + nomes.length * 26 + (jp ? 18 : 0);
    faixa(alturaTopo, 'url(#tema)');
    for (const n of nomes) { y += 26; texto(n, L / 2, y + 2, { tam: 20, peso: 700, cor: t.letra, meio: true }); }
    if (jp) { y += 18; texto(jp, L / 2, y + 2, { cor: t.letra, meio: true }); }
    y += 16;

    if (imagem) {
        partes.push(`<image x="${M}" y="${y + 8}" width="${L - M * 2}" height="300" preserveAspectRatio="xMidYMid meet" href="${xml(imagem)}"/>`);
        y += 316;
    }

    const biograficos = [['Gênero', i.genero], ['Idade', i.idade], ['Altura', i.altura], ['Peso', i.peso], ['Aniversário', i.aniversario]];
    const produto = [['Lançamento', i.lancamento], ['Criador', i.criador], ['Provedor de voz', i.voicer], ['Ilustrador', i.ilustradores],
        ['Grupo', i.grupo], ['Tipo', i.tipo], ['Código', i.codigo], ['Modelo', i.modelo], ['Status', i.status], ['Website', i.website]];
    for (const [cabecalho, lista] of [['Informação Biográfica', biograficos], ['Informação de Produto', produto]]) {
        if (lista.some(x => limpar(x[1]))) { titulo(cabecalho); dados(lista); }
    }

    if (limpar(estado.intro)) { titulo('Introdução'); paragrafo(estado.intro, { max: 8 }); }

    if (estado.produto.bancos.length) {
        titulo('Bancos de voz');
        for (const b of estado.produto.bancos) {
            y += 6;
            paragrafo(`${b.nome || 'Sem nome'} (${b.plataforma})`, { cor: '#f0e68c' });
            const resumo = [b.genero, b.range, b.tempo].map(limpar).filter(Boolean).join(' · ');
            if (resumo) paragrafo(resumo, { tam: 11, cor: '#a0a0b0' });
            if (b.detalhes) paragrafo(b.detalhes, { max: 3, tam: 11 });
        }
    }

    else {
        // bancos fora do lugar usual (o formulário não os lê): mostra pelo menos os nomes
        const nomes = bancosNoCodigo(codigo);
        if (nomes.length) {
            titulo('Bancos de voz');
            for (const n of nomes) paragrafo('• ' + n, { tam: 11 });
        }
    }

    const p = estado.produto;
    const termos = [['R-18', p.r18], ['Comercial (voz)', p.comVB], ['Comercial (personagem)', p.comChar], ['Derivados', p.derivados]];
    if (termos.some(x => limpar(x[1]))) {
        titulo('Termos de Uso');
        dados(termos.map(([r, v]) => [r === 'Comercial (personagem)' ? 'Comercial (pers.)' : r, v || 'Informação desconhecida']));
    }

    if (estado.exemplos.length) {
        titulo('Exemplos de uso');
        for (const e of estado.exemplos.slice(0, 10)) {
            if (limpar(e.titulo)) paragrafo(`• ${e.titulo}${e.produtor ? ' — ' + e.produtor : ''}`, { max: 2, tam: 11 });
        }
        if (estado.exemplos.length > 10) paragrafo(`e mais ${estado.exemplos.length - 10}`, { tam: 11, cor: '#a0a0b0' });
    }

    const altura = Math.ceil(y + M);
    const paradas = (t.cores.length > 1 ? t.cores : [t.cores[0], t.cores[0]])
        .map((c, n, a) => `<stop offset="${n / (a.length - 1)}" stop-color="${xml(c)}"/>`).join('');
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${altura}" viewBox="0 0 ${L} ${altura}" font-family="'JetBrains Mono', monospace">`
        + `<defs><linearGradient id="tema" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${L}" y2="0">${paradas}</linearGradient></defs>`
        + `<rect width="${L}" height="${altura}" fill="#25252b"/>${partes.join('')}</svg>`;
}

if (typeof module !== 'undefined') module.exports = { previaSVG, bancosNoCodigo };
else Object.assign(root, { previaSVG, bancosNoCodigo });
})(this);
