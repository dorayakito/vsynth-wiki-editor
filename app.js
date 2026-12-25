// Interface: monta os formulários a partir do estado e devolve o wikitexto (wiki.js).
'use strict';

const WIKI = 'https://vsynthbr.fandom.com/pt-br';
const RASCUNHO = 'vsb-editor-rascunho';
const $ = sel => document.querySelector(sel);

let estado = Wiki.estadoVazio();
let doc = null;          // texto original da página importada ou colada
let original = '';
let importada = false;    // a página já existe na wiki
let abaAtual = 'basico';

/* ---------- definição dos formulários ---------- */

const TERMOS = ['Proibido', 'Permitido', 'Permitido com permissão do criador', 'Informação desconhecida'];

const CAMPOS_BANCO = [
    ['nome', 'Nome do banco', { ph: 'Ex: -mocaccino- ou VCV Lite', req: true, dica: "Como o banco é chamado. Vira o nome da aba na página." }],
    [['plataforma', 'Sintetizador', { tipo: 'select', opcoes: Wiki.PLATAFORMAS, dica: "Programa para o qual o banco foi feito." }],
     ['categoria', 'Categoria', { tipo: 'select', opcoes: [['padrao', 'Padrão'], ['adicional', 'Adicional']], dica: "Adicional: bancos extras, fora os principais." }]],
    [['genero', 'Gênero musical recomendado', { ph: 'Ex: Pop, rock e dance', dica: "Estilos em que o banco soa melhor." }],
     ['tempo', 'Tempo recomendado', { ph: 'Ex: 80~220 BPM', dica: "Faixa de BPM em que funciona bem." }]],
    [['range', 'Alcance vocal', { ph: 'Ex: B2~C#5', dica: "Nota mais grave e mais aguda confortáveis, de dó a si (C a B) com a oitava." }],
     ['sample', 'Amostra de áudio', { ph: 'Ex: NOME-doremi.ogg', dica: "Nome do arquivo já enviado à wiki, com extensão (um “dó ré mi” cantado)." }]],
    ['detalhes', 'Sobre o banco', { tipo: 'area', ph: 'Como soa, quando foi gravado…', req: true, dica: "Visão geral: timbre, proposta do banco e quando foi lançado." }],
    ['fonetica', 'Fonética e recomendações de uso', { tipo: 'area', ph: 'Formato de gravação, tons, reclist, resampler, flags…', dica: "Método (CV, VCV, CVVC…), idiomas, tons gravados, reclist e resampler ou flags que combinam. Citar o método ajuda a sugerir as categorias." }],
    ['issues', 'Problemas conhecidos', { tipo: 'area', linhas: 2, dica: "Sons faltando, ruídos, configurações a corrigir. Se não houver, deixe vazio." }],
    ['cor', 'Cor da caixa', { tipo: 'cor', vazio: 'Mesma do personagem', dica: "Só mude se este banco tiver uma cor própria." }]
];

const CAMPOS_MUSICA = [
    [['titulo', 'Título (romanizado)', { ph: 'Ex: Donut Hole', req: true, dica: "Nome da música em letras latinas." }],
     ['original', 'Título na língua original', { ph: 'Ex: ドーナツホール', dica: "Só se a língua original usar outra escrita." }]],
    [['cantor', 'Cantor(es)', { req: true, dica: "Bancos de voz que cantam. Vem preenchido com o nome do personagem." }], ['produtor', 'Produtor(es)', { req: true, dica: "Quem fez o cover ou a música original." }]],
    ['descricao', 'Descrição', { ph: 'Ex: Vídeo de lançamento do banco', dica: "Algo relevante: se é o vídeo de lançamento, por exemplo. Música original em outra língua precisa de tradução em português na wiki." }],
    [['yt', 'YouTube', { ph: 'Cole o link do vídeo', link: 'yt', dica: "Pode colar o link inteiro: só o código do vídeo é guardado." }], ['nn', 'Niconico', { ph: 'Cole o link (sm…)', link: 'nn', dica: "Pode colar o link inteiro." }]],
    ['sc', 'SoundCloud', { ph: 'Cole o link da faixa', link: 'sc', dica: "Link da faixa pública no SoundCloud." }],
    ['outros', 'Outros links (wikitexto)', { ocultarVazio: true, dica: "Links de outros sites, em wikitexto." }],
    [['imagem', 'Miniatura', { ph: 'MusicIcon-Nome.jpg', dica: "Capa ou thumbnail enviada à wiki, com extensão." }],
     ['aba', 'Aba', { ph: 'Ex: UTAU', lista: Wiki.PLATAFORMAS, dica: "Só se quiser separar as músicas em abas por sintetizador." }]],
    ['cor', 'Cor da caixa', { tipo: 'cor', vazio: 'Mesma do personagem', dica: "Só mude se quiser uma cor diferente nesta caixa." }]
];

const galeria = (chave, titulo, dica) => ({
    lista: `galeria.${chave}`, titulo, dica, item: 'imagem', campos: [
        ['arquivo', 'Nome do arquivo', { ph: 'Ex: Nome ref.png', dica: 'Arquivo já enviado à wiki, com extensão.' }],
        [['descricao', 'Legenda', { dica: 'O que a imagem mostra.' }], ['artista', 'Artista', { dica: 'Sai como “Arte feita por …”.' }]]
    ]
});

// Cada aba tem blocos; "secao" liga o bloco à seção da página (para o aviso de formatação).
const ABAS = [
    ['basico', 'Personagem', [
        { secao: 'infobox', titulo: 'Personagem', dica: "Dados que aparecem na caixa lateral da página. Campos com * são os essenciais; o que ficar vazio não aparece.", campos: [
            [['info.nome', 'Nome', { ph: 'Ex: VIICTOR', req: true, dica: "Como o personagem é conhecido. Vira o título da infobox; use o mesmo nome da página." }], ['info.nomeJp', 'Nome em japonês', { ph: 'Ex: ヴィートル', dica: "Grafia em katakana, hiragana ou kanji. Deixe vazio se não houver." }]],
            [['info.genero', 'Gênero', { lista: ['Masculino', 'Feminino', 'Não-binário', 'Andrógino', 'Gênero fluido', 'Desconhecido'], dica: "Como o personagem se identifica. Pode escolher da lista ou escrever." }],
             ['info.idade', 'Idade', { ph: 'Ex: 18 anos', dica: "Idade do personagem, não a do voicer. Se não tiver, deixe vazio." }]],
            [['info.altura', 'Altura', { ph: 'Ex: 1,76m', dica: "Altura do personagem, com unidade. Se não tiver, deixe vazio." }], ['info.peso', 'Peso', { ph: 'Ex: 64kg', dica: "Peso do personagem, com unidade. Se não tiver, deixe vazio." }]],
            ['info.aniversario', 'Aniversário', { ph: 'Ex: 15 de julho', dica: "Dia e mês por extenso. Se for a data de lançamento, pode indicar entre parênteses." }]
        ] },
        { lista: 'info.imagens', titulo: 'Imagens da infobox', item: 'imagem', dica: 'Arte oficial mais atual. Envie o arquivo à wiki antes e digite o nome exato, com extensão. Com um design por sintetizador, adicione várias e dê um rótulo a cada uma.', campos: [
            [['arquivo', 'Nome do arquivo', { ph: 'Ex: VIICTOR.png', dica: 'Igual ao da wiki, com maiúsculas e extensão.' }], ['rotulo', 'Rótulo da aba', { ph: 'Ex: UTAU', dica: 'Nome que aparece na aba da imagem.' }]]
        ] },
        { secao: 'infobox', titulo: 'Sobre o banco de voz', dica: "Informações de produto, também na caixa lateral.", campos: [
            ['info.lancamento', 'Data de lançamento', { ph: 'Ex: 15 de julho de 2013', req: true, dica: "Primeiro lançamento. Se saiu em mais de um sintetizador, indique a data de cada um." }],
            [['info.criador', 'Criador', { req: true, dica: "Quem criou o banco de voz. Pode ser mais de uma pessoa." }], ['info.voicer', 'Provedor de voz', { req: true, dica: "Quem deu a voz. Pode ser a mesma pessoa que criou." }]],
            ['info.ilustradores', 'Ilustradores', { tipo: 'area', linhas: 3, ph: 'Um por linha', dica: "Quem fez as artes oficiais, um nome por linha. Sempre credite os artistas." }],
            [['info.status', 'Status', { lista: ['Ativo', 'Descontinuado', 'Privado', 'Privado temporariamente', 'Em desenvolvimento', 'Cancelado'], dica: "Situação atual do banco: ativo, descontinuado, privado…" }],
             ['info.website', 'Site ou rede oficial', { ph: 'https://…', dica: "Página ou rede social oficial. Para mostrar um texto no lugar do endereço: [https://… Site oficial]." }]],
            ['info.theme', 'Cor do personagem', { tipo: 'cor', vazio: 'Sem cor definida', dica: "Cor da infobox. As caixas de bancos e músicas usam a mesma, se você não escolher outra." }],
            [['info.grupo', 'Grupo', { dica: "Grupo ou estúdio ao qual o banco pertence, se houver." }], ['info.tipo', 'Tipo', { dica: "Ex.: MARIAloid. Comum em UTAUs antigos; pode ficar vazio." }]],
            [['info.codigo', 'Código', { ph: 'Ex: Rx01', dica: "Código do banco (comum em UTAUs antigos). Pode ficar vazio." }], ['info.modelo', 'Modelo', { ph: 'Ex: 01', dica: "Número de modelo (comum em UTAUs antigos). Pode ficar vazio." }]]
        ] }
    ]],
    ['historia', 'História e conceito', [
        { secao: 'intro', titulo: 'Introdução', dica: "O primeiro texto que o leitor vê. Escreva com suas palavras: texto copiado de outro site não é permitido.", campos: [
            ['intro', 'Texto de abertura', { tipo: 'area', linhas: 5, req: true, ph: 'é um UTAU brasileiro criado por…', dica: "Um ou dois parágrafos: quem é, quem criou, quando saiu e em quais sintetizadores. O nome em negrito é colocado no começo se você não escrever." }]
        ] },
        { secao: 'historia', titulo: 'História', dica: "Seção opcional.", campos: [['historia', 'História do personagem', { tipo: 'area', linhas: 6, dica: "História do personagem dentro do universo dele. Se não houver, deixe vazio e a seção não aparece." }]] },
        { secao: 'conceito', titulo: 'Conceito', dica: "Quem é o personagem e como ele se parece. Cada campo vazio fica de fora.", campos: [
            ['conceito.detalhes', 'Detalhes do personagem', { tipo: 'area', linhas: 5, ph: "*'''Gosta de:''' …\n*'''Personalidade:''' …", dica: "Espécie, sexualidade, gostos, desgostos e personalidade. Comece a linha com * para tópicos e use '''três aspas''' para negrito." }],
            ['conceito.etimologia', 'Etimologia do nome', { tipo: 'area', dica: "Significado do nome. Se não houver um significado específico, pode dizer isso." }],
            ['conceito.fisica', 'Descrição física', { tipo: 'area', dica: "Cabelos, olhos, pele e outros traços do corpo." }],
            ['conceito.vestimentas', 'Vestimentas', { tipo: 'area', dica: "Roupas do design principal." }],
            ['conceito.acessorios', 'Acessórios', { tipo: 'area', linhas: 2, ph: 'Se não tiver, escreva “Nenhum”', dica: "Itens que usa ou carrega. Se não tiver, escreva “Nenhum”." }],
            ['conceito.aparencia', 'Outras observações de aparência', { tipo: 'area', ocultarVazio: true, dica: "Texto de aparência que não se encaixa nos três campos acima." }],
            ['conceito.relacoes', 'Relações', { tipo: 'area', dica: "Outros personagens ligados a este no universo dele. Só cite relações que o outro autor confirmou. [[Nome]] cria link para a página." }],
            ['conceito.outros', 'Outros subtópicos (wikitexto)', { tipo: 'area', ocultarVazio: true, dica: "Subtópicos próprios da página, mantidos em wikitexto." }]
        ] }
    ]],
    ['bancos', 'Bancos e termos', [
        { secao: 'produto', titulo: 'Desenvolvimento', dica: "Antes da lista de bancos.", campos: [['produto.desc', 'Sobre o desenvolvimento', { tipo: 'area', ph: 'Opcional', dica: "Curiosidades sobre como o banco foi feito. Opcional." }]] },
        { secao: 'produto', lista: 'produto.bancos', titulo: 'Bancos de voz', item: 'banco de voz', dica: 'Um cartão por banco lançado, descontinuado ou privado. Banco ainda no começo, sem demonstração pública, não entra na wiki.', nome: b => b.nome, novo: { plataforma: 'UTAU', categoria: 'padrao' }, campos: CAMPOS_BANCO },
        { secao: 'produto', titulo: 'Termos de uso', dica: 'Se o criador não disse nada sobre um item, deixe vazio: sai como “Informação desconhecida”.', campos: [
            ['produto.r18', 'Conteúdo R-18 permitido?', { lista: TERMOS, dica: "Se pode usar em conteúdo adulto, e se precisa de permissão." }],
            ['produto.comVB', 'Uso comercial do banco de voz permitido?', { lista: TERMOS, dica: "Se pode ganhar dinheiro com trabalhos que usam a voz." }],
            ['produto.comChar', 'Uso comercial do personagem permitido?', { lista: TERMOS, dica: "Se pode vender produtos ou artes do personagem." }],
            ['produto.derivados', 'Os termos valem para personagens e vozes derivados?', { lista: ['Sim', 'Não', 'Derivados são proibidos', 'Sim, e derivados requerem permissão do criador'], dica: "Se as regras acima também valem para derivados (outras versões da voz ou do personagem)." }],
            ['produto.adicionais', 'Termos adicionais', { tipo: 'area', linhas: 2, ph: 'Link ou onde encontrar. Vazio sai como “Não há”.', dica: "Outras regras, ou o link dos termos completos." }],
            ['produto.extra', 'Observações depois dos termos', { tipo: 'area', ocultarVazio: true, dica: "Texto que vem logo depois da lista de termos." }]
        ] }
    ]],
    ['musicas', 'Músicas', [
        { secao: 'exemplos', lista: 'exemplos', titulo: 'Exemplos de uso', item: 'música', nome: m => m.titulo, dica: 'O modelo da wiki sugere de 5 a 10 obras públicas em que o banco é o vocal principal.', campos: CAMPOS_MUSICA }
    ]],
    ['galeria', 'Galeria', [
        { secao: 'galeria', ...galeria('oficial', 'Artes oficiais', "Artes feitas ou encomendadas pelo criador. Nada de conteúdo NSFW.") },
        { secao: 'galeria', ...galeria('capas', 'Capas de covers e originais', "Capas usadas em músicas com o banco.") },
        { secao: 'galeria', ...galeria('refs', 'Reference sheets e logotipos', "Fichas de referência do design e logos.") },
        { secao: 'galeria', ...galeria('extras', 'Artes extras', "Outras artes, como fanarts autorizadas pelo artista.") },
        { secao: 'galeria', titulo: 'Outros', ocultarVazio: true, campos: [['galeria.outros', 'Outros subtópicos (wikitexto)', { tipo: 'area', linhas: 6, ocultarVazio: true, dica: "Subtópicos próprios da galeria, mantidos em wikitexto." }]] }
    ]],
    ['extras', 'Downloads e extras', [
        { secao: 'downloads', lista: 'downloads.links', titulo: 'Downloads', item: 'link', dica: 'Se o criador tornou os bancos privados, não coloque links: explique isso nas notas abaixo.', campos: [
            ['nome', 'Nome do banco', { dica: 'O que aparece antes do link.' }], [['url', 'Endereço', { ph: 'https://…', dica: 'Link direto para baixar. Sem endereço, o item não entra na página.' }], ['host', 'Onde está', { dica: 'Vira o texto do link.', lista: ['MediaFire', 'Google Drive', 'MEGA', 'Dropbox', 'BowlRoll', 'Site oficial'] }]]
        ] },
        { secao: 'downloads', titulo: '', campos: [['downloads.outros', 'Notas e outros downloads', { tipo: 'area', ph: 'Ex: os bancos estão privados desde… / modelos MMD', dica: "Aviso de banco privado, modelos MMD, conteúdos extras. Aceita wikitexto." }]] },
        { secao: 'curiosidades', titulo: 'Curiosidades', dica: "Fatos soltos e interessantes sobre o banco ou o personagem.", campos: [['curiosidades', 'Uma por linha', { tipo: 'area', linhas: 5, dica: "Uma por linha; o marcador de lista é colocado sozinho." }]] },
        { secao: 'links', lista: 'links.lista', titulo: 'Links externos', item: 'link', dica: 'Sites oficiais e fontes usadas para escrever a página.', campos: [[['nome', 'Nome do site', { dica: 'Ex.: Site oficial, Toyhouse.' }], ['url', 'Endereço', { ph: 'https://…', dica: 'Endereço completo, com https://.' }]]] },
        { secao: 'links', titulo: '', ocultarVazio: true, campos: [['links.outros', 'Outros conteúdos (wikitexto)', { tipo: 'area', ocultarVazio: true, dica: "Texto da seção que não é um link simples." }]] }
    ]],
    ['publicar', 'Categorias', [{ categorias: true }]]
];

/* ---------- estado ---------- */

const pegar = (obj, caminho) => caminho.split('.').reduce((o, k) => o[k], obj);
const por = (obj, caminho, valor) => {
    const ks = caminho.split('.'), ultimo = ks.pop();
    ks.reduce((o, k) => o[k], obj)[ultimo] = valor;
};

function el(tag, attrs = {}, ...filhos) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
        if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
        else if (v !== false && v != null) e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...filhos.filter(f => f != null && f !== false));
    return e;
}

/* ---------- campos ---------- */

// Aceita o link inteiro e guarda só o que o template {{external}} espera.
function idDoLink(tipo, v) {
    const s = v.trim();
    const m = {
        yt: s.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|live|embed)\/)([\w-]{11})/),
        nn: s.match(/(?:nicovideo\.jp\/watch\/|nico\.ms\/)(\w+)/),
        sc: s.match(/soundcloud\.com\/([^?#\s]+?)\/?(?:[?#]|$)/)
    }[tipo];
    return m ? m[1] : s;
}

let proximoId = 0;

function campo(obj, [chave, rotulo, op = {}], aoMudar) {
    const valor = pegar(obj, chave) || '';
    if (op.ocultarVazio && !valor) return null;
    const id = 'c' + (++proximoId);
    const mudar = v => { por(obj, chave, v); aoMudar(); };
    let controle, extra;

    if (op.tipo === 'area') {
        controle = el('textarea', { id, rows: op.linhas || 3, placeholder: op.ph, oninput: e => mudar(e.target.value) });
        controle.value = valor;
    } else if (op.tipo === 'select' || op.tipo === 'cor') {
        const opcoes = op.tipo === 'cor'
            ? [['', op.vazio], ...Object.keys(CORES).map(c => [c, c])]
            : op.opcoes.map(o => Array.isArray(o) ? o : [o, o]);
        if (valor && !opcoes.some(o => o[0] === valor)) opcoes.push([valor, `${valor} (fora da lista)`]);
        controle = el('select', { id, onchange: e => { mudar(e.target.value); if (extra) pintar(extra, e.target.value); } },
            ...opcoes.map(([v, t]) => el('option', { value: v }, t)));
        controle.value = valor;
        if (op.tipo === 'cor') { extra = el('span', { class: 'amostra' }, 'Aa'); pintar(extra, valor); }
    } else {
        const lista = op.lista && el('datalist', { id: id + 'l' }, ...op.lista.map(v => el('option', { value: v })));
        controle = el('input', { id, type: 'text', placeholder: op.ph, list: lista && id + 'l', autocomplete: 'off',
            oninput: e => mudar(op.link ? idDoLink(op.link, e.target.value) : e.target.value),
            onchange: e => { if (op.link) e.target.value = idDoLink(op.link, e.target.value); } });
        controle.value = valor;
        extra = lista;
    }

    return el('div', { class: 'form-group', 'data-campo': chave },
        el('label', { for: id }, rotulo, op.req ? el('em', {}, ' *') : null),
        op.tipo === 'cor' ? el('div', { class: 'cor' }, controle, extra) : controle,
        op.tipo === 'cor' ? null : extra,
        op.dica ? el('span', { class: 'hint' }, op.dica) : null);
}

function pintar(amostra, nome) {
    amostra.style.cssText = CORES[nome] || '';
    amostra.hidden = !CORES[nome];
}

function linhas(obj, campos, aoMudar) {
    return campos.map(c => typeof c[0] === 'string'
        ? campo(obj, c, aoMudar)
        : el('div', { class: 'form-row' }, ...c.map(x => campo(obj, x, aoMudar))));
}

function bloco(def) {
    if (def.categorias) return blocoCategorias();

    const filhos = [];
    if (def.titulo) filhos.push(el('h2', { class: 'section-title' }, def.titulo));
    if (def.dica) filhos.push(el('p', { class: 'section-description' }, def.dica));

    if (!def.lista) {
        if (def.ocultarVazio && def.campos.every(c => !pegar(estado, c[0]))) return null;
        filhos.push(...linhas(estado, def.campos, atualizar).filter(Boolean));
    } else {
        const itens = pegar(estado, def.lista);
        itens.forEach((item, i) => {
            const titulo = el('span', {}, `${def.item} ${i + 1}`);
            const nomear = () => { titulo.textContent = `${def.item} ${i + 1}${def.nome && def.nome(item) ? ': ' + def.nome(item) : ''}`; };
            nomear();
            const botao = (icone, texto, acao, desligado) => el('button', { class: 'btn btn-icon', type: 'button', title: texto, 'aria-label': texto, disabled: desligado, onclick: acao },
                el('i', { class: 'fi fi-rr-' + icone }));
            const trocar = j => { [itens[i], itens[j]] = [itens[j], itens[i]]; redesenhar(); };
            filhos.push(el('div', { class: 'card' },
                el('div', { class: 'card-header' }, titulo, el('div', {},
                    botao('angle-small-up', 'Subir', () => trocar(i - 1), i === 0),
                    botao('angle-small-down', 'Descer', () => trocar(i + 1), i === itens.length - 1),
                    botao('trash', 'Remover', () => { itens.splice(i, 1); redesenhar(); }))),
                ...linhas(item, def.campos, () => { nomear(); atualizar(); }).filter(Boolean)));
        });
        filhos.push(el('button', { class: 'btn btn-add', type: 'button', onclick: () => {
            const novo = { ...def.novo };
            for (const c of def.campos) for (const [chave] of (typeof c[0] === 'string' ? [c] : c)) novo[chave] = novo[chave] || '';
            if (def.lista === 'exemplos') { novo.cantor = estado.info.nome; novo.outros = ''; }
            itens.push(novo);
            redesenhar();
        } }, el('i', { class: 'fi fi-rr-plus' }), ` Adicionar ${def.item}`));
    }
    return el('div', { class: 'bloco' }, ...filhos);
}

/* ---------- categorias ---------- */

const CATEGORIAS = [
    ['Tipo', ['Bancos de voz', 'UTAU', 'OpenUtau', 'DeepVocal', 'DiffSinger', 'NIAONiao', 'RVC', 'NNSVS/ENUNU']],
    ['Origem', ['UTAUs do Brasil', 'UTAUs de Portugal', 'OpenUTAUs do Brasil', 'DeepVocals do Brasil', 'DiffSingers do Brasil', 'RVCs do Brasil']],
    ['Voz', ['Vocais masculinos', 'Vocais femininos', 'Vocais neutros', 'Vocais andróginos', 'Vocais inanimados']],
    ['Idiomas', ['Vocais portugueses', 'Vocais japoneses', 'Vocais ingleses', 'Vocais espanhóis', 'Vocais chineses', 'Vocais monolíngues', 'Vocais bilíngues', 'Vocais trilíngues', 'Vocais multilíngues']],
    ['Gravação', ['Bancos de voz CV', 'Bancos de voz VCV', 'Bancos de voz VCV Lite', 'Bancos de voz CVVC', 'Bancos de voz VCCV', 'Bancos de voz CVC', 'Bancos de voz CVVV', 'Bancos de voz CVVX', 'Bancos de voz RENTAN', 'Bancos de voz ARPAsing']],
    ['Situação', ['Bancos de voz descontinuados', 'Bancos de voz privados', 'Bancos de voz em desenvolvimento']]
];

function sugestoes() {
    const s = new Set(['Bancos de voz']);
    const { info, produto } = estado;
    for (const b of produto.bancos) {
        s.add(b.plataforma);
        const texto = `${b.nome} ${b.fonetica}`;
        for (const metodo of ['CV', 'VCV', 'CVVC', 'VCCV', 'CVC', 'CVVV']) {
            if (new RegExp(`(^|[^A-Za-z])${metodo}($|[^A-Za-z])`, 'i').test(texto)) s.add('Bancos de voz ' + metodo);
        }
    }
    const genero = { masculino: 'Vocais masculinos', feminino: 'Vocais femininos' }[info.genero.trim().toLowerCase()];
    if (genero) s.add(genero);
    if (/descontinuad/i.test(info.status)) s.add('Bancos de voz descontinuados');
    if (/privad/i.test(info.status)) s.add('Bancos de voz privados');
    if (/desenvolvimento/i.test(info.status)) s.add('Bancos de voz em desenvolvimento');
    const criador = info.criador.trim();
    if (criador && !/[[\]<>|,]/.test(criador)) s.add(criador);
    return [...s].filter(c => !estado.categorias.includes(c));
}

function blocoCategorias() {
    const marcar = (nome, sim) => {
        estado.categorias = sim ? [...estado.categorias, nome] : estado.categorias.filter(c => c !== nome);
        redesenhar();
    };
    const caixa = (nome, marcada, aoMudar) => {
        const i = el('input', { type: 'checkbox', onchange: e => aoMudar(e.target.checked) });
        i.checked = marcada;
        return el('label', { class: 'checkbox-label' }, i, nome);
    };
    const conhecidas = new Set(CATEGORIAS.flatMap(g => g[1]));
    const sug = sugestoes();
    const nova = el('input', { type: 'text', id: 'novaCategoria', placeholder: 'Ex: o nome do criador', 'aria-label': 'Nova categoria' });

    return el('div', { class: 'bloco' },
        el('h2', { class: 'section-title' }, 'Categorias'),
        el('p', { class: 'section-description' }, 'As categorias fazem a página aparecer nas listas da wiki. Marque o tipo, a origem, a voz, os idiomas e o método de gravação.'),
        sug.length ? el('div', { class: 'sugestoes' }, el('span', {}, 'Sugeridas pelo que você preencheu:'),
            ...sug.map(n => el('button', { class: 'btn', type: 'button', onclick: () => marcar(n, true) }, '+ ' + n))) : null,
        ...CATEGORIAS.map(([grupo, nomes]) => el('fieldset', {}, el('legend', {}, grupo),
            el('div', { class: 'categorias-grid' }, ...nomes.map(n => caixa(n, estado.categorias.includes(n), v => marcar(n, v)))))),
        el('fieldset', {}, el('legend', {}, 'Outras'),
            el('div', { class: 'categorias-grid' }, ...estado.categorias.filter(c => !conhecidas.has(c)).map(n => caixa(n, true, () => marcar(n, false)))),
            el('form', { class: 'import-box', onsubmit: e => { e.preventDefault(); const v = nova.value.trim(); if (v && !estado.categorias.includes(v)) marcar(v, true); } },
                nova, el('button', { class: 'btn', type: 'submit' }, 'Adicionar'))),
        el('h2', { class: 'section-title' }, 'Avisos no topo da página'),
        el('p', { class: 'section-description' }, 'Caixas de aviso antes do conteúdo. Use só se fizer sentido.'),
        caixa('Página em andamento ({{WIP}})', estado.wip, v => { estado.wip = v; atualizar(); }),
        caixa('Verificada pelo criador ({{Verificado}}): marque só se o criador confirmou as informações', estado.verificado, v => { estado.verificado = v; atualizar(); }));
}

/* ---------- desenho ---------- */

function travada(secao) {
    return doc && doc.protegidas.includes(secao) && !doc.liberadas.includes(secao);
}

function desenharFormulario() {
    const indice = ABAS.findIndex(a => a[0] === abaAtual);
    const form = $('#formulario');
    const avisadas = new Set();
    const blocos = [];

    if (abaAtual === 'bancos' && !estado.produto.bancos.length && bancosNoCodigo($('#codigoOutput').value).length) {
        blocos.push(el('div', { class: 'aviso' }, el('p', {},
            'Os bancos de voz desta página estão fora da seção “Informações do Produto”, por isso não aparecem aqui. Edite direto no código: adicionar pelo formulário criaria uma segunda lista.')));
    }

    for (const def of ABAS[indice][2]) {
        const b = bloco(def);
        if (!b) continue;
        if (travada(def.secao)) {
            if (!avisadas.has(def.secao)) {
                avisadas.add(def.secao);
                blocos.push(el('div', { class: 'aviso' },
                    el('p', {}, 'Esta seção da página tem formatação que o formulário não entende por inteiro. Ela está preservada como no original: edite direto no código.'),
                    el('button', { class: 'btn', type: 'button', onclick: () => {
                        if (!confirm('O formulário vai reescrever a seção inteira e pode apagar parte do conteúdo e da formatação. Continuar?')) return;
                        doc.liberadas.push(def.secao);
                        redesenhar();
                    } }, 'Editar pelo formulário mesmo assim')));
            }
            b.querySelectorAll('input, textarea, select, button').forEach(x => { x.disabled = true; });
        }
        blocos.push(b);
    }

    const passo = (i, texto) => el('button', { class: 'btn', type: 'button', onclick: () => irPara(ABAS[i][0]) }, texto);
    blocos.push(el('div', { class: 'passos' },
        indice > 0 ? passo(indice - 1, `← ${ABAS[indice - 1][1]}`) : el('span'),
        indice < ABAS.length - 1 ? passo(indice + 1, `${ABAS[indice + 1][1]} →`) : null));
    form.replaceChildren(...blocos);
}

function desenharAbas() {
    $('#abas').replaceChildren(...ABAS.map(([id, nome], i) => el('button', {
        class: 'tab' + (id === abaAtual ? ' active' : ''), type: 'button', 'aria-current': id === abaAtual && 'step', onclick: () => irPara(id)
    }, el('small', {}, String(i + 1)), nome)));
}

function irPara(aba, chave) {
    abaAtual = aba;
    desenharAbas();
    desenharFormulario();
    const alvo = chave && $(`[data-campo="${chave}"]`);
    if (alvo) {
        alvo.scrollIntoView({ block: 'center' });
        const c = alvo.querySelector('input, textarea, select');
        if (c) c.focus({ preventScroll: true });
    } else if ($('#abas').getBoundingClientRect().top < 0) $('#abas').scrollIntoView();
}

function pendencias() {
    const i = estado.info, falta = [];
    const pedir = (ok, texto, aba, chave) => { if (!ok) falta.push({ texto, aba, chave }); };
    pedir(i.nome.trim(), 'Nome do personagem', 'basico', 'info.nome');
    pedir(i.imagens.some(x => x.arquivo.trim()), 'Pelo menos uma imagem', 'basico');
    pedir(i.lancamento.trim(), 'Data de lançamento', 'basico', 'info.lancamento');
    pedir(i.criador.trim(), 'Criador', 'basico', 'info.criador');
    pedir(i.voicer.trim(), 'Provedor de voz', 'basico', 'info.voicer');
    pedir(estado.intro.trim(), 'Texto de abertura', 'historia', 'intro');
    pedir(estado.produto.bancos.length, 'Pelo menos um banco de voz', 'bancos');
    pedir(estado.categorias.length, 'Categorias', 'publicar');
    return falta;
}

function desenharPendencias() {
    const falta = pendencias();
    $('#pendencias summary').textContent = falta.length ? `O que falta (${falta.length})` : 'O essencial está preenchido ✓';
    $('#pendencias ul').replaceChildren(...falta.map(f => el('li', {},
        el('button', { type: 'button', onclick: () => irPara(f.aba, f.chave) }, f.texto))));
}

// Arte principal: o nome do arquivo digitado vira o endereço dele na wiki.
function arteprincipal() {
    const nome = estado.info.imagens.map(x => x.arquivo.trim().replace(/^\[\[|\]\]$/g, '').split('|')[0].replace(/^(Arquivo|File):/i, ''))
        .find(n => /\.\w{3,4}$/.test(n));
    return nome ? `${WIKI}/wiki/Especial:Redirect/file/${encodeURIComponent(nome)}` : '';
}

function desenharPrevia() {
    const caixa = $('#previa');
    if (caixa.hidden) return;
    caixa.innerHTML = previaSVG(estado, CORES, arteprincipal(), $('#codigoOutput').value);   // o SVG já vem escapado
    const img = caixa.querySelector('image');
    if (img) img.addEventListener('error', () => avisar('A imagem não foi encontrada na wiki. Confira o nome, com maiúsculas e extensão.', true));
}

function mostrar(modo) {
    const previa = modo === 'previa';
    $('#codigoOutput').hidden = $('#acoesCodigo').hidden = previa;
    $('#previa').hidden = $('#acoesPrevia').hidden = !previa;
    $('#btnModoCodigo').setAttribute('aria-pressed', !previa);
    $('#btnModoPrevia').setAttribute('aria-pressed', previa);
    desenharPrevia();
}

// Para o arquivo baixado funcionar sozinho, a imagem vai embutida quando a wiki permite.
async function embutir(endereco) {
    try {
        const resposta = await fetch(endereco);
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const blob = await resposta.blob();
        return await new Promise((ok, erro) => {
            const leitor = new FileReader();
            leitor.onload = () => ok(leitor.result);
            leitor.onerror = erro;
            leitor.readAsDataURL(blob);
        });
    } catch (e) {
        console.warn('Imagem não embutida:', e);
        return endereco;
    }
}

async function baixarSVG() {
    const arte = arteprincipal();
    const imagem = arte && await embutir(arte);
    const url = URL.createObjectURL(new Blob([previaSVG(estado, CORES, imagem, $('#codigoOutput').value)], { type: 'image/svg+xml' }));
    el('a', { href: url, download: (estado.info.nome.trim().replace(/[\\/:*?"<>|]+/g, '-') || 'previa') + '.svg' }).click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (arte && imagem === arte) avisar('SVG baixado, mas a imagem ficou como link para a wiki', true);
}

let tempoPrevia, tempoSalvar;

// Chamada a cada mudança nos campos: atualiza código, pendências, prévia e rascunho.
function atualizar() {
    const vazio = !doc && JSON.stringify(estado) === JSON.stringify(Wiki.estadoVazio());
    $('#codigoOutput').value = vazio ? '' : Wiki.montar(estado, doc);
    desenharPendencias();
    clearTimeout(tempoPrevia);
    tempoPrevia = setTimeout(desenharPrevia, 500);
    salvar();
}

function redesenhar() {
    const y = window.scrollY;
    desenharFormulario();
    window.scrollTo(0, y);
    atualizar();
}

/* ---------- rascunho ---------- */

function salvar() {
    clearTimeout(tempoSalvar);
    tempoSalvar = setTimeout(gravar, 400);
}

function gravar() {
    clearTimeout(tempoSalvar);
    try {
        localStorage.setItem(RASCUNHO, JSON.stringify({ original, estado, importada, liberadas: doc ? doc.liberadas : [] }));
        $('#salvo').textContent = 'Rascunho salvo neste navegador';
    } catch (e) {
        $('#salvo').textContent = 'Não foi possível salvar o rascunho';
    }
}

function restaurar() {
    try {
        const r = JSON.parse(localStorage.getItem(RASCUNHO));
        if (!r) return;
        if (r.original) {
            original = r.original;
            doc = Wiki.ler(original).doc;
            doc.liberadas = r.liberadas || [];
        }
        estado = r.estado;
        importada = !!r.importada;
    } catch (e) {
        console.error('Rascunho ilegível:', e);
    }
}

// Passa a tratar "codigo" como o original (importação ou edição manual).
function carregar(codigo) {
    original = codigo;
    ({ estado, doc } = Wiki.ler(codigo));
    desenharFormulario();
    desenharPendencias();
    desenharPrevia();
    gravar();
}

const temConteudo = () => $('#codigoOutput').value.trim() !== '';

/* ---------- ações ---------- */

let tempoToast;
function avisar(mensagem, erro) {
    const t = $('#toast');
    t.textContent = mensagem;
    t.className = 'toast show' + (erro ? ' error' : '');
    clearTimeout(tempoToast);
    tempoToast = setTimeout(() => t.classList.remove('show'), 3500);
}

function nomeDaPagina(texto) {
    try {
        const u = new URL(texto);
        const m = u.pathname.match(/\/wiki\/(.+)$/);
        return m && u.hostname === 'vsynthbr.fandom.com' ? decodeURIComponent(m[1]) : '';
    } catch (e) {
        return texto;
    }
}

function rotularBotaoWiki() {
    $('#rotuloWiki').textContent = importada ? 'Editar na wiki' : 'Criar página na wiki';
}

async function importar(evento) {
    evento.preventDefault();
    const nome = nomeDaPagina($('#importUrl').value.trim());
    if (!nome) return avisar('Use o nome da página ou um link de vsynthbr.fandom.com', true);
    if (temConteudo() && !confirm('Importar vai substituir o que está no editor. Continuar?')) return;

    $('#carregando').hidden = false;
    try {
        const url = `${WIKI}/api.php?action=query&titles=${encodeURIComponent(nome)}&redirects=1&prop=revisions&rvprop=content&format=json&origin=*`;
        const resposta = await fetch(url);
        if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
        const pagina = Object.values((await resposta.json()).query.pages)[0];
        if (!pagina.revisions) return avisar('Página não encontrada na wiki', true);
        importada = true;
        $('#codigoOutput').value = pagina.revisions[0]['*'];
        carregar(pagina.revisions[0]['*']);
        rotularBotaoWiki();
        avisar(`“${pagina.title}” importada`);
    } catch (erro) {
        console.error('Erro ao importar:', erro);
        avisar('Não deu para importar. Confira a conexão e tente de novo.', true);
    } finally {
        $('#carregando').hidden = true;
    }
}

async function copiar() {
    if (!temConteudo()) return avisar('Ainda não há código para copiar', true);
    try {
        await navigator.clipboard.writeText($('#codigoOutput').value);
        new Audio('save.mp3').play().catch(() => { });
        avisar('Código copiado. Cole no Editor Fonte da wiki.');
    } catch (e) {
        $('#codigoOutput').select();
        avisar('Não deu para copiar sozinho. O código está selecionado: use Ctrl+C.', true);
    }
}

function abrirNaWiki() {
    const nome = estado.info.nome.trim() || nomeDaPagina($('#importUrl').value.trim());
    if (!nome) return avisar('Preencha o nome do personagem primeiro', true);
    window.open(`${WIKI}/wiki/${encodeURIComponent(nome.replace(/ /g, '_'))}?action=edit`, '_blank', 'noopener');
}

function novaPagina() {
    if (temConteudo() && !confirm('Começar uma página nova apaga o rascunho atual. Continuar?')) return;
    estado = Wiki.estadoVazio();
    doc = null;
    original = '';
    importada = false;
    rotularBotaoWiki();
    $('#importUrl').value = '';
    abaAtual = 'basico';
    desenharAbas();
    redesenhar();
}

/* ---------- início ---------- */

$('#importForm').addEventListener('submit', importar);
$('#btnCopiar').addEventListener('click', copiar);
$('#btnModoCodigo').addEventListener('click', () => mostrar('codigo'));
$('#btnModoPrevia').addEventListener('click', () => mostrar('previa'));
$('#btnBaixar').addEventListener('click', baixarSVG);
$('#btnWiki').addEventListener('click', abrirNaWiki);
$('#btnLimpar').addEventListener('click', novaPagina);
$('#btnGuia').addEventListener('click', () => { $('#guia').hidden = !$('#guia').hidden; });
document.querySelectorAll('[data-zoom]').forEach(img => img.addEventListener('click', () => {
    $('#zoom img').src = img.src;
    $('#zoom img').alt = img.alt;
    $('#zoom').showModal();
}));
$('#zoom').addEventListener('click', () => $('#zoom').close());

let tempoCodigo;
$('#codigoOutput').addEventListener('input', () => {
    clearTimeout(tempoCodigo);
    tempoCodigo = setTimeout(() => carregar($('#codigoOutput').value), 600);
});
// Ao voltar para o formulário, aplica na hora o que foi digitado no código.
$('#codigoOutput').addEventListener('change', () => {
    clearTimeout(tempoCodigo);
    if ($('#codigoOutput').value !== original) carregar($('#codigoOutput').value);
});
window.addEventListener('pagehide', gravar);

restaurar();
rotularBotaoWiki();
atualizar();
desenharAbas();
desenharFormulario();
