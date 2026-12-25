// Leitura e geração do wikitexto. Sem DOM, para poder ser testado no Node (teste.js).
//
// A página é dividida em blocos (infobox, introdução, cada seção "==…=="). Um bloco só é
// reescrito quando os campos dele mudam; o resto sai exatamente como estava no original.
(function (root) {
'use strict';

const ORDEM = ['intro', 'historia', 'conceito', 'produto', 'exemplos', 'downloads', 'curiosidades', 'galeria', 'links', 'refs'];

const TITULOS = {
    'história': 'historia', 'historia': 'historia',
    'conceito': 'conceito',
    'informações do produto': 'produto',
    'exemplos de uso': 'exemplos',
    'downloads': 'downloads',
    'curiosidades': 'curiosidades',
    'galeria': 'galeria',
    'links externos': 'links',
    'referências': 'refs'
};

const PLATAFORMAS = ['UTAU', 'OpenUtau', 'DeepVocal', 'NIAONiao', 'DiffSinger', 'RVC', 'NNSVS/ENUNU', 'VocalSharp'];

const INFO = [
    ['genero', 'gênero'], ['idade', 'idade'], ['altura', 'altura'], ['peso', 'peso'], ['aniversario', 'aniversário'],
    null,
    ['lancamento', 'lançamento_inicial'], ['criador', 'criador'], ['voicer', 'voicer'], ['ilustradores', 'ilustrador'],
    ['grupo', 'grupo'], ['tipo', 'tipo'], ['codigo', 'código'], ['modelo', 'modelo'], ['status', 'status'],
    ['website', 'website'], ['theme', 'theme']
];

const GALERIAS = [
    ['oficial', 'Artes oficiais', /oficia/],
    ['capas', 'Capas de covers e/ou originais', /capa/],
    ['refs', 'Reference sheets e logotipos', /reference|logo/],
    ['extras', 'Artes extras', /extra/]
];

function estadoVazio() {
    return {
        verificado: false, wip: false,
        info: { nome: '', nomeJp: '', imagens: [], genero: '', idade: '', altura: '', peso: '', aniversario: '',
            lancamento: '', criador: '', voicer: '', ilustradores: '', grupo: '', tipo: '', codigo: '', modelo: '',
            status: '', website: '', theme: '', outros: [] },
        intro: '',
        historia: '',
        conceito: { detalhes: '', etimologia: '', fisica: '', vestimentas: '', acessorios: '', aparencia: '', relacoes: '', outros: '' },
        produto: { desc: '', bancos: [], r18: '', comVB: '', comChar: '', derivados: '', adicionais: '', extra: '' },
        exemplos: [],
        downloads: { links: [], outros: '' },
        curiosidades: '',
        galeria: { oficial: [], capas: [], refs: [], extras: [], outros: '' },
        links: { lista: [], outros: '' },
        categorias: []
    };
}

/* ---------- utilidades ---------- */

const t = s => (s || '').trim();
const semComentarios = s => (s || '').replace(/<!--[\s\S]*?-->/g, '');

// Posição logo depois do "}}" que fecha o "{{" aberto em "inicio". -1 se não fechar.
function fimDoTemplate(s, inicio) {
    let nivel = 0;
    for (let i = inicio; i < s.length - 1; i++) {
        if (s.startsWith('<!--', i)) { const f = s.indexOf('-->', i); if (f < 0) return -1; i = f + 2; continue; }
        if (s[i] === '{' && s[i + 1] === '{') { nivel++; i++; }
        else if (s[i] === '}' && s[i + 1] === '}') { nivel--; i++; if (!nivel) return i + 1; }
    }
    return -1;
}

// Divide o miolo de um template nos "|" que não estão dentro de outra construção.
function dividirParametros(s) {
    const partes = [];
    let chaves = 0, colchetes = 0, bloco = 0, ultimo = 0;
    for (let i = 0; i < s.length; i++) {
        const c = s[i], d = s[i + 1];
        if (c === '<') {
            if (s.startsWith('<!--', i)) { const f = s.indexOf('-->', i); i = f < 0 ? s.length : f + 2; continue; }
            if (/^<(gallery|tabber|nowiki)\b/i.test(s.slice(i, i + 9))) bloco++;
            else if (/^<\/(gallery|tabber|nowiki)>/i.test(s.slice(i, i + 10))) bloco--;
        }
        else if (c === '{' && d === '{') { chaves++; i++; }
        else if (c === '}' && d === '}') { chaves--; i++; }
        else if (c === '[' && d === '[') { colchetes++; i++; }
        else if (c === ']' && d === ']') { colchetes--; i++; }
        else if (c === '|' && !chaves && !colchetes && !bloco) { partes.push(s.slice(ultimo, i)); ultimo = i + 1; }
    }
    partes.push(s.slice(ultimo));
    return partes;
}

function parametros(template) {
    return dividirParametros(semComentarios(template.slice(2, -2))).slice(1).map(p => {
        const i = p.indexOf('=');
        return i < 0 ? [null, t(p)] : [t(p.slice(0, i)), t(p.slice(i + 1))];
    });
}

// Encontra todos os templates {{Nome…}} de um texto.
function templates(s, nome) {
    const re = new RegExp('\\{\\{\\s*' + nome + '\\s*(?=[|}<])', 'ig');
    const achados = [];
    let m;
    while ((m = re.exec(s))) {
        const fim = fimDoTemplate(s, m.index);
        if (fim < 0) break;
        achados.push({ inicio: m.index, fim, texto: s.slice(m.index, fim) });
        re.lastIndex = fim;
    }
    return achados;
}

// Separa um texto em subseções de um nível: {intro, partes:[{titulo, corpo, bruto}]}
function subsecoes(s, nivel) {
    const eq = '='.repeat(nivel);
    const re = new RegExp('^' + eq + '(?!=)[ \\t]*(.*?)[ \\t]*' + eq + '[ \\t]*(?:<!--.*?-->[ \\t]*)?$', 'gm');
    const marcas = [...s.matchAll(re)];
    return {
        intro: s.slice(0, marcas.length ? marcas[0].index : s.length),
        partes: marcas.map((m, i) => {
            const fim = i + 1 < marcas.length ? marcas[i + 1].index : s.length;
            return { titulo: m[1], corpo: s.slice(m.index + m[0].length, fim), bruto: s.slice(m.index, fim) };
        })
    };
}

const nomeDaSecao = titulo => titulo.replace(/<ref[\s\S]*?(<\/ref>|\/>)/gi, '').replace(/<[^>]*>/g, '').replace(/'''?/g, '').trim().toLowerCase();

/* ---------- leitura ---------- */

function lerInfobox(tpl, info) {
    const p = {};
    for (const [k, v] of parametros(tpl)) {
        // "|-" é só o separador entre os dois grupos da predefinição
        if (k === null) { if (v && v !== '-') info.outros.push([null, v]); continue; }
        p[k.toLowerCase()] = v;
    }
    const usar = k => { const v = p[k] || ''; delete p[k]; return v; };

    const nome = usar('name');
    const m = nome.match(/^([\s\S]*?)\s*<br\s*\/?>\s*<small>([\s\S]*?)<\/small>$/i);
    info.nome = m ? m[1] : nome;
    info.nomeJp = m ? m[2] : '';

    const imagem = usar('image');
    const linhas = /^\[\[/.test(imagem) ? [imagem] : imagem.replace(/<\/?gallery[^>]*>/gi, '\n').split('\n');
    info.imagens = linhas.map(t).filter(Boolean).map(l => {
        const i = l.startsWith('[[') ? -1 : l.indexOf('|');
        return i < 0 ? { arquivo: l, rotulo: '' } : { arquivo: t(l.slice(0, i)), rotulo: t(l.slice(i + 1)) };
    });

    const lista = v => v.split(/<br\s*\/?>/i).map(t).filter(Boolean).join('\n');
    const singular = lista(usar('ilustrador'));
    const plural = lista(usar('ilustradores'));
    info.ilustradores = plural && (!singular || /^diversos$/i.test(singular)) ? plural : singular || plural;

    for (const par of INFO) {
        if (par && par[0] !== 'ilustradores') info[par[0]] = usar(par[1]);
    }
    for (const [k, v] of Object.entries(p)) if (v) info.outros.push([k, v]);
}

function lerConceito(corpo, c) {
    const { intro, partes } = subsecoes(corpo, 3);
    const outros = [t(intro)];
    for (const s of partes) {
        const nome = nomeDaSecao(s.titulo);
        if (/^detalhes d/.test(nome)) c.detalhes = t(s.corpo);
        else if (nome === 'etimologia') c.etimologia = t(s.corpo);
        else if (nome === 'relações') c.relacoes = t(s.corpo);
        else if (nome === 'aparência') {
            let sobra = s.corpo;
            for (const [id, rotulo] of [['fisica', 'Descrição física'], ['vestimentas', 'Vestimentas'], ['acessorios', 'Acessórios']]) {
                const re = new RegExp("^\\*[ \\t]*'''\\s*" + rotulo + "\\s*:?\\s*'''[ \\t]*:?[ \\t]*([\\s\\S]*?)(?=\\n\\*[ \\t]*'''|\\n[ \\t]*\\n|(?![\\s\\S]))", 'im');
                const m = sobra.match(re);
                if (m) { c[id] = t(m[1]); sobra = sobra.replace(m[0], ''); }
            }
            c.aparencia = t(sobra);
        }
        else outros.push(t(s.bruto));
    }
    c.outros = outros.filter(Boolean).join('\n\n');
}

function lerBanco(tpl, nome, plataforma, categoria) {
    const p = {};
    for (const [k, v] of parametros(tpl)) if (k) p[k.toLowerCase()] = v;
    const sample = (p.sample || '').match(/^\[\[\s*(?:File|Arquivo|Ficheiro)\s*:\s*([^\]|]+)\]\]$/i);
    return {
        nome, plataforma, categoria,
        cor: p.color || '', genero: p.genre || '', tempo: p.tempo || '', range: p.range || '',
        detalhes: p.details || '', fonetica: p.phonetic || '', issues: p.issues || '',
        sample: sample ? t(sample[1]) : p.sample || ''
    };
}

function lerProduto(corpo, pr) {
    const primeiro = corpo.search(/^===|<tabber>/m);
    pr.desc = t(corpo.slice(0, primeiro < 0 ? corpo.length : primeiro));

    let plataforma = 'UTAU', categoria = 'padrao', nome = '', fimAnterior = 0;
    const re = /^(={3,6})[ \t]*(.*?)[ \t]*\1[ \t]*$|^[ \t]*\|-\|[ \t]*([^\n]*?)=[ \t]*$|\{\{\s*Product[ _]Information/gm;
    let m;
    while ((m = re.exec(corpo))) {
        if (m[1]) {
            const titulo = nomeDaSecao(m[2]);
            const p = PLATAFORMAS.find(x => x.toLowerCase() === titulo);
            if (p) plataforma = p;
            if (/adiciona/.test(titulo)) categoria = 'adicional';
            else if (/padr/.test(titulo) || p) categoria = 'padrao';
        } else if (m[3] !== undefined) nome = t(m[3]);
        else {
            const fim = fimDoTemplate(corpo, m.index);
            if (fim < 0) break;
            pr.bancos.push(lerBanco(corpo.slice(m.index, fim), nome, plataforma, categoria));
            nome = '';
            re.lastIndex = fimAnterior = fim;
        }
    }

    const termo = (pergunta) => {
        const m = corpo.match(new RegExp("^\\*[ \\t]*'''[^'\\n]*" + pergunta + "[^\\n]*?'''[ \\t]*(.*)$", 'im'));
        return m ? t(m[1]).replace(/[;.]$/, '') : '';
    };
    pr.r18 = termo('R-?18');
    pr.comVB = termo('comercial do banco');
    pr.comChar = termo('comercial do personagem');
    pr.derivados = termo('derivados');
    pr.adicionais = termo('Termos adicionais');

    const [, termos] = corpo.split(/^===[^\n]*Termos de Uso[^\n]*===[ \t]*$/m);
    if (termos) {
        pr.extra = t(termos.split('\n').filter(l => !/^\*[ \t]*'''[^\n]*(R-?18|comercial do banco|comercial do personagem|derivados|Termos adicionais)/i.test(l)).join('\n'));
    }
}

function lerExemplos(corpo) {
    const abas = [...corpo.matchAll(/^[ \t]*\|-\|[ \t]*([^\n]*?)=[ \t]*$/gm)];
    return templates(corpo, 'Music[ _]Info').map(tpl => {
        const p = {};
        const aba = abas.filter(a => a.index < tpl.inicio).pop();
        for (const [k, v] of parametros(tpl.texto)) if (k) p[k.toLowerCase()] = v;
        let titulo = (p.title || '').replace(/^<small>([\s\S]*)<\/small>$/i, '$1'), original = '';
        const m = titulo.match(/^([\s\S]*?)\s*<br\s*\/?>\s*\(([\s\S]*)\)$/i);
        if (m) { titulo = m[1]; original = m[2]; }
        const e = { aba: aba ? t(aba[1]) : '', imagem: p.image || '', titulo, original, cantor: p.singer || '', produtor: p.producer || '',
            descricao: p.description || '', cor: p.color || '', yt: '', nn: '', sc: '', outros: '' };
        const sobra = (p.links || '').replace(/\{\{\s*external\s*\|\s*(yt|nn|sc)-ico\s*\|\s*([^|}]*?)\s*(?:\|\s*Oficial\s*)?\}\}/gi,
            (tudo, tipo, id) => { tipo = tipo.toLowerCase(); if (e[tipo]) return tudo; e[tipo] = id; return ''; });
        e.outros = t(sobra);
        return e;
    });
}

function lerDownloads(corpo, d) {
    const sobra = [];
    for (const linha of corpo.split('\n')) {
        const m = linha.match(/^\*[ \t]*'''(.+?):?'''[ \t]*:?[ \t]*\[(https?:\/\/[^\s\]]+)(?:[ \t]+([^\]]*))?\][ \t]*$/);
        if (m) d.links.push({ nome: t(m[1]), url: m[2], host: t(m[3]) });
        else sobra.push(linha);
    }
    d.outros = sobra.join('\n');
    if (d.links.length) d.outros = d.outros.replace(/^===\s*(<u>)?\s*Bancos de voz\s*(<\/u>)?\s*===[ \t]*$/im, '');
    d.outros = t(d.outros);
}

function lerGaleria(corpo, g) {
    const { intro, partes } = subsecoes(corpo, 3);
    const outros = [];
    const itens = (texto, destino) => {
        const resto = texto.replace(/<gallery[^>]*>([\s\S]*?)<\/gallery>/gi, (_, miolo) => {
            for (const linha of miolo.split('\n').map(t).filter(Boolean)) {
                const i = linha.indexOf('|');
                const item = { arquivo: i < 0 ? linha : t(linha.slice(0, i)), descricao: '', artista: '' };
                let legenda = i < 0 ? '' : t(linha.slice(i + 1)).replace(/^<center>/i, '').replace(/<\/center>$/i, '');
                const m = legenda.match(/^([\s\S]*?)(?:<br\s*\/?>)?\s*Arte feita por\s+([\s\S]*)$/i);
                if (m) { legenda = m[1]; item.artista = t(m[2]); }
                item.descricao = t(legenda);
                destino.push(item);
            }
            return '';
        });
        if (t(resto)) outros.push(t(resto));
    };
    itens(intro, g.oficial);
    for (const s of partes) {
        const nome = nomeDaSecao(s.titulo);
        const grupo = GALERIAS.find(x => x[2].test(nome));
        if (grupo) itens(s.corpo, g[grupo[0]]);
        else outros.push(t(s.bruto));
    }
    g.outros = outros.join('\n\n');
}

function lerLinks(corpo, l) {
    const sobra = [];
    for (const linha of corpo.split('\n')) {
        const m = linha.match(/^\*[ \t]*\[(https?:\/\/[^\s\]]+)[ \t]+([^\]]+)\][ \t]*$/);
        if (m) l.lista.push({ url: m[1], nome: t(m[2]) });
        else sobra.push(linha);
    }
    l.outros = t(sobra.join('\n'));
}

function lerSecao(chave, corpo, estado) {
    corpo = semComentarios(corpo);
    if (chave === 'historia') estado.historia = t(corpo);
    else if (chave === 'conceito') lerConceito(corpo, estado.conceito);
    else if (chave === 'produto') lerProduto(corpo, estado.produto);
    else if (chave === 'exemplos') estado.exemplos = lerExemplos(corpo);
    else if (chave === 'downloads') lerDownloads(corpo, estado.downloads);
    else if (chave === 'curiosidades') estado.curiosidades = t(corpo).replace(/^\*[ \t]*/gm, '');
    else if (chave === 'galeria') lerGaleria(corpo, estado.galeria);
    else if (chave === 'links') lerLinks(corpo, estado.links);
}

/* ---------- geração ---------- */

function gerarInfobox(e) {
    const i = e.info;
    const linhas = [];
    const par = (k, v) => { if (t(v)) linhas.push(`|${k}=${t(v)}`); };

    par('name', t(i.nomeJp) ? `${t(i.nome)}<br><small>${t(i.nomeJp)}</small>` : i.nome);
    const imagens = i.imagens.filter(x => t(x.arquivo));
    if (imagens.length === 1 && !t(imagens[0].rotulo)) par('image', t(imagens[0].arquivo));
    else if (imagens.length) {
        par('image', `<gallery>\n${imagens.map(x => t(x.rotulo) ? `${t(x.arquivo)}|${t(x.rotulo)}` : t(x.arquivo)).join('\n')}\n</gallery>`);
    }
    for (const campo of INFO) {
        if (!campo) { linhas.push('|-'); continue; }
        const [id, chave] = campo;
        par(chave, id === 'ilustradores' ? i[id].split('\n').map(t).filter(Boolean).join('<br>') : i[id]);
    }
    for (const [k, v] of i.outros) linhas.push(k === null ? `|${v}` : `|${k}=${v}`);
    return `{{Character_info\n${linhas.join('\n')}\n}}`;
}

function gerarIntro(e) {
    const texto = t(e.intro);
    if (!texto) return '';
    const nome = t(e.info.nome);
    if (!nome || texto.includes("'''")) return texto;
    const jp = t(e.info.nomeJp);
    return `'''${nome}'''${jp ? ` (${jp})` : ''} ${texto}`;
}

const secao = (titulo, partes) => {
    const corpo = partes.filter(Boolean).join('\n\n');
    return corpo ? `==${titulo}==\n${corpo}` : '';
};
const sub = (titulo, corpo) => t(corpo) ? `===<u>${titulo}</u>===\n${t(corpo)}` : '';

function gerarConceito(e) {
    const c = e.conceito;
    const aparencia = [['Descrição física', c.fisica], ['Vestimentas', c.vestimentas], ['Acessórios', c.acessorios]]
        .filter(x => t(x[1])).map(([r, v]) => `*'''${r}:''' ${t(v)}`).join('\n');
    return secao('Conceito', [sub('Detalhes do personagem', c.detalhes), sub('Etimologia', c.etimologia),
        sub('Aparência', [t(c.aparencia), aparencia].filter(Boolean).join('\n')), sub('Relações', c.relacoes), t(c.outros)]);
}

function gerarBanco(b, tema) {
    const p = [['Genre', b.genero], ['Tempo', b.tempo], ['Range', b.range], ['Details', b.detalhes], ['Phonetic', b.fonetica],
        ['Issues', b.issues], ['Sample', t(b.sample) && (/^[[{<]/.test(t(b.sample)) ? t(b.sample) : `[[File:${t(b.sample)}]]`)],
        ['color', t(b.cor) || tema]];
    return `|-|${t(b.nome) || 'Sem nome'}=\n{{Product Information\n${p.filter(x => t(x[1])).map(([k, v]) => `|${k}=${t(v)}`).join('\n')}\n}}`;
}

function gerarProduto(e) {
    const p = e.produto, tema = t(e.info.theme);
    const tabber = lista => `<tabber>\n${lista.map(b => gerarBanco(b, tema)).join('\n')}\n</tabber>`;
    const blocos = [t(p.desc)];

    if (p.bancos.length) {
        const plataformas = [...new Set(p.bancos.map(b => b.plataforma))];
        const varias = plataformas.length > 1;
        const partes = ['===<u>Bancos de voz</u>==='];
        for (const plat of plataformas) {
            const daqui = p.bancos.filter(b => b.plataforma === plat);
            if (varias) partes.push(`====${plat}====`);
            const adicionais = daqui.filter(b => b.categoria === 'adicional');
            const padroes = daqui.filter(b => b.categoria !== 'adicional');
            const eq = varias ? '=====' : '====';
            if (padroes.length) partes.push((adicionais.length ? `${eq}Bancos de voz padrões${eq}\n` : '') + tabber(padroes));
            if (adicionais.length) partes.push(`${eq}Bancos de voz adicionais${eq}\n` + tabber(adicionais));
        }
        blocos.push(partes.join('\n'));
    }

    const termos = [['Conteúdo R-18 permitido?', p.r18], ['Uso comercial do banco de voz permitido?', p.comVB],
        ['Uso comercial do personagem permitido?', p.comChar],
        ['Esses termos aplicam-se a personagens/vozes derivados?', p.derivados], ['Termos adicionais?', p.adicionais]];
    if (p.bancos.length || termos.some(x => t(x[1]))) {
        blocos.push('===<u>Termos de Uso</u>===\n' + termos.map(([q, v], i) =>
            `*'''${q}''' ${t(v).replace(/[;.]$/, '') || (i === 4 ? 'Não há' : 'Informação desconhecida')}${i === 4 ? '.' : ';'}`).join('\n')
            + (t(p.extra) ? '\n' + t(p.extra) : ''));
    }
    return secao('Informações do Produto', blocos);
}

function gerarExemplos(e) {
    const lista = e.exemplos.filter(x => Object.entries(x).some(([k, v]) => k !== 'cor' && k !== 'aba' && t(v)));
    const bloco = x => {
        const titulo = t(x.original) ? `<small>${t(x.titulo)}<br>(${t(x.original)})</small>` : t(x.titulo) && `<small>${t(x.titulo)}</small>`;
        const links = ['yt', 'nn', 'sc'].filter(k => t(x[k])).map(k => `{{external|${k}-ico|${t(x[k])}|Oficial}}`);
        if (t(x.outros)) links.push(t(x.outros));
        const p = [['image', x.imagem], ['title', titulo], ['singer', x.cantor], ['producer', x.produtor],
            ['description', x.descricao], ['links', links.join(' ')], ['color', t(x.cor) || t(e.info.theme)]];
        return `{{Music Info\n${p.filter(y => t(y[1])).map(([k, v]) => `|${k}=${t(v)}`).join('\n')}\n}}`;
    };
    if (!lista.length) return '';
    const abas = [...new Set(lista.map(x => t(x.aba)))];
    const corpo = abas.some(Boolean)
        ? `<tabber>\n${abas.map(a => `|-|${a || 'Outros'}=\n${lista.filter(x => t(x.aba) === a).map(bloco).join('\n')}\n{{clr}}`).join('\n')}\n</tabber>`
        : lista.map(bloco).join('\n') + '\n\n{{clr}}';
    return `==Exemplos de uso==\n${corpo}`;
}

function gerarDownloads(e) {
    const d = e.downloads;
    const links = d.links.filter(x => t(x.url)).map(x => `*'''${t(x.nome) || 'Download'}:''' [${t(x.url)} ${t(x.host) || 'Link'}]`);
    return secao('Downloads', [links.length && `===<u>Bancos de voz</u>===\n${links.join('\n')}`, t(d.outros)]);
}

function gerarGaleria(e) {
    const g = e.galeria;
    const blocos = GALERIAS.map(([chave, titulo]) => {
        const linhas = g[chave].filter(x => t(x.arquivo)).map(x => {
            const legenda = [t(x.descricao), t(x.artista) && `Arte feita por ${t(x.artista)}`].filter(Boolean).join('<br>');
            return legenda ? `${t(x.arquivo)}|<center>${legenda}</center>` : t(x.arquivo);
        });
        return linhas.length ? `===<u>${titulo}</u>===\n<gallery position="center">\n${linhas.join('\n')}\n</gallery>` : '';
    });
    return secao('Galeria', [...blocos, t(g.outros)]);
}

function gerarSecao(chave, e) {
    switch (chave) {
        case 'infobox': return gerarInfobox(e);
        case 'intro': return gerarIntro(e);
        case 'historia': return secao('História', [t(e.historia)]);
        case 'conceito': return gerarConceito(e);
        case 'produto': return gerarProduto(e);
        case 'exemplos': return gerarExemplos(e);
        case 'downloads': return gerarDownloads(e);
        case 'curiosidades': return secao('Curiosidades', [e.curiosidades.split('\n').map(t).filter(Boolean)
            .map(l => /^[*#:]/.test(l) ? l : '*' + l).join('\n')]);
        case 'galeria': return gerarGaleria(e);
        case 'links': return secao('Links externos', [e.links.lista.filter(x => t(x.url))
            .map(x => `*[${t(x.url)} ${t(x.nome) || t(x.url)}]`).join('\n'), t(e.links.outros)]);
        case 'categorias': return e.categorias.map(c => `[[Categoria:${c}]]`).join('\n');
        default: return '';
    }
}

/* ---------- conferência de perdas ---------- */

const PADRAO = /^(=+)\s*(história|conceito|informações do produto|exemplos de uso|downloads|curiosidades|galeria|links externos|detalhes d[oa] personagem|etimologia|aparência|relações|bancos de voz( padrões| adicionais)?|termos de uso|artes oficiais|artes extras|capas de covers e\/ou originais|reference sheets e logotipos|utau|openutau|deepvocal|niaoniao|diffsinger|rvc)\s*\1$/;

function palavras(s) {
    const limpo = s.replace(/<!--[\s\S]*?-->/g, ' ')
        .split('\n').filter(l => {
            const titulo = l.trim().replace(/<[^>]*>/g, '').toLowerCase();
            return !PADRAO.test(titulo) && !/^\s*\|[^|=\n]*=\s*$/.test(l) && !/^\s*\*\s*'''[^'\n]+'''\s*$/.test(l);
        }).join('\n').replace(/<\/?[a-z][^<>]*>/gi, ' ')
        .replace(/\{\{\s*(clr|clear)\s*\}\}/gi, ' ').toLowerCase();
    const conta = new Map();
    for (const p of limpo.match(/[\p{L}\p{N}]+/gu) || []) conta.set(p, (conta.get(p) || 0) + 1);
    return conta;
}

// Verdadeiro se alguma palavra do original não reaparece no texto regenerado pelo formulário.
function perde(original, gerado) {
    const g = palavras(gerado);
    for (const [p, n] of palavras(original)) if ((g.get(p) || 0) < n) return true;
    return false;
}

/* ---------- documento ---------- */

// Retorna {estado, doc}. "doc" guarda o texto original de cada bloco.
function ler(codigo) {
    const estado = estadoVazio();
    const doc = { antes: '', blocos: [], categorias: '', base: {}, protegidas: [], liberadas: [] };
    codigo = codigo.replace(/\r\n?/g, '\n');

    let resto = codigo;
    const [infobox] = templates(codigo, 'Character[ _]info');
    if (infobox) {
        doc.antes = codigo.slice(0, infobox.inicio);
        lerInfobox(infobox.texto, estado.info);
        doc.blocos.push({ chave: 'infobox', texto: infobox.texto });
        resto = codigo.slice(infobox.fim);
    }
    estado.verificado = /\{\{\s*Verificado\b/i.test(doc.antes);
    estado.wip = /\{\{\s*WIP\b/i.test(doc.antes);

    const fim = resto.match(/(?:\s*(?:\[\[\s*(?:Categoria|Category)\s*:[^\]\n]*\]\]|<!--(?:(?!-->)[\s\S])*-->))+\s*$/i);
    if (fim && /\[\[\s*Categor/i.test(fim[0])) {
        doc.categorias = fim[0];
        resto = resto.slice(0, fim.index);
        estado.categorias = [...doc.categorias.replace(/<!--[\s\S]*?-->/g, '').matchAll(/\[\[\s*(?:Categoria|Category)\s*:\s*([^\]|\n]+?)\s*(?:\|[^\]]*)?\]\]/gi)].map(m => m[1]);
    }

    const { intro, partes } = subsecoes(resto, 2);
    if (intro) {
        estado.intro = t(intro);
        doc.blocos.push({ chave: 'intro', texto: intro });
    }
    const vistas = new Set();
    for (const s of partes) {
        let chave = TITULOS[nomeDaSecao(s.titulo)] || null;
        if (chave && vistas.has(chave)) chave = null;
        if (chave) { vistas.add(chave); lerSecao(chave, s.corpo, estado); }
        doc.blocos.push({ chave, titulo: s.titulo, texto: s.bruto });
    }

    for (const b of doc.blocos) {
        if (!b.chave) continue;
        doc.base[b.chave] = gerarSecao(b.chave, estado);
        if (b.chave !== 'infobox' && b.chave !== 'refs' && perde(b.texto, doc.base[b.chave])) doc.protegidas.push(b.chave);
    }
    doc.base.categorias = gerarSecao('categorias', estado);
    return { estado, doc };
}

// Monta o wikitexto. Sem "doc", é uma página nova.
function montar(estado, doc) {
    doc = doc || { antes: '', blocos: [], categorias: '', base: {}, protegidas: [], liberadas: [] };
    const mudou = (chave, texto) => (chave in doc.base ? texto !== doc.base[chave] : texto !== '');
    const travada = chave => doc.protegidas.includes(chave) && !doc.liberadas.includes(chave);

    // blocos originais, reescritos só se os campos mudaram
    const saida = [];
    for (const b of doc.blocos) {
        if (!b.chave || b.chave === 'refs' || travada(b.chave)) { saida.push({ chave: b.chave, texto: b.texto }); continue; }
        const novo = gerarSecao(b.chave, estado);
        if (!mudou(b.chave, novo)) saida.push({ chave: b.chave, texto: b.texto });
        else if (novo) saida.push({ chave: b.chave, texto: novo + (b.texto.match(/\s*$/)[0] || '\n\n') });
    }

    // blocos que não existiam no original, na ordem do modelo da wiki
    const posicao = c => (c === 'infobox' ? -1 : ORDEM.indexOf(c));
    for (const chave of ['infobox', ...ORDEM]) {
        if (chave === 'refs' || doc.blocos.some(b => b.chave === chave)) continue;
        const novo = gerarSecao(chave, estado);
        if (!novo || (chave === 'infobox' && !/\|/.test(novo))) continue;
        let i = 0;
        while (i < saida.length && !(saida[i].chave && posicao(saida[i].chave) > posicao(chave))) i++;
        if (i > 0 && !/\n\s*\n$/.test(saida[i - 1].texto)) saida[i - 1] = { ...saida[i - 1], texto: saida[i - 1].texto.replace(/\s*$/, '\n\n\n') };
        saida.splice(i, 0, { chave, texto: novo + '\n\n\n' });
    }

    let antes = doc.antes;
    for (const [marca, nome] of [['wip', 'WIP'], ['verificado', 'Verificado']]) {
        const re = new RegExp('\\{\\{\\s*' + nome + '\\b[^{}]*\\}\\}\\n?', 'i');
        if (estado[marca] && !re.test(antes)) antes = `{{${nome}}}` + antes;
        if (!estado[marca]) antes = antes.replace(re, '');
    }

    let corpo = antes + saida.map(b => b.texto).join('');
    const tinhaRef = doc.blocos.some(b => /<ref[ >]/i.test(b.texto));
    if (!tinhaRef && /<ref[ >]/i.test(corpo) && !/<\/?\s*references\b/i.test(corpo)) corpo = corpo.replace(/\s*$/, '\n\n\n==Referências==\n<references />');

    const cats = gerarSecao('categorias', estado);
    if (mudou('categorias', cats)) {
        corpo = corpo.replace(/\s*$/, '') + (cats ? '\n\n\n' + cats : '');
    } else corpo += doc.categorias;
    return corpo;
}

const api = { ler, montar, estadoVazio, gerarSecao, perde, PLATAFORMAS };
if (typeof module !== 'undefined') module.exports = api;
else root.Wiki = api;
})(this);
