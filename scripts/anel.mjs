// Arcano Rings & Runes — núcleo: guarda magias num item (Anel de Armazenar Magias) e gasta ao usar.
// Regras do desenho:
//  - cada magia guardada é uma atividade "Conjurar" (cast) nativa do dnd5e no próprio anel;
//    o sistema cria a cópia da magia na ficha, com CD, ataque, atributo e nível do conjurador original;
//  - ao usar, a magia sai da lista na hora; a atividade só é apagada quando não houver
//    concentração nela (apagar antes derrubaria a concentração);
//  - capacidade = soma dos níveis guardados (padrão 5), nível máximo por magia (padrão 3).

export const ID = "arcano-anel";

/* Idioma do módulo: segue o Foundry ou é forçado (en / pt-BR) na configuração do módulo. */
export const IDIOMAS = {auto: "AANEL.Idioma.auto", en: "English", "pt-BR": "Português (Brasil)"};
let dicionario = null;

/** Traduz uma chave completa ("AANEL.…") no idioma do módulo. */
export const traduzir = chave => {
  if ( dicionario ) {
    const v = foundry.utils.getProperty(dicionario, chave);
    if ( typeof v === "string" ) return v;
  }
  return game.i18n.localize(chave);
};

export const t = (chave, dados) => {
  let texto = traduzir(`AANEL.${chave}`);
  for ( const [k, v] of Object.entries(dados ?? {}) ) texto = texto.replaceAll(`{${k}}`, v);
  return texto;
};

/** Carrega o idioma escolhido na configuração. Em "auto" não faz nada. */
export async function carregarIdioma() {
  const idioma = game.settings.get(ID, "idioma");
  if ( !(idioma in IDIOMAS) || (idioma === "auto") ) return;
  try {
    const resposta = await fetch(`modules/${ID}/lang/${idioma}.json`);
    dicionario = await resposta.json();
  } catch(e) { console.warn(`${ID} | não foi possível carregar o idioma ${idioma}`, e); }
}

/* ------------------------------------------------------------------ */
/*  Leitura                                                            */
/* ------------------------------------------------------------------ */

/** Lê uma marcação do módulo sem depender de getFlag (que recusa escopo de módulo inativo). */
export const flag = (doc, chave) => foundry.utils.getProperty(doc?.flags?.[ID] ?? {}, chave);

/**
 * Itens reconhecidos sozinhos (qualquer compêndio: SRD 2014, 2024, Livro do Mestre, Babele em português).
 * capacidade = soma de círculos; nivelMax = círculo máximo por magia; maxMagias = 0 (sem limite de quantidade).
 */
export const MODELOS = [
  {
    chave: "anel",
    nome: /ring[- ]of[- ]spell[- ]storing|anel[- ]d[eo][- ]armazenar[- ]magias?|anel[- ]armazenador/i,
    capacidade: 5, nivelMax: 3, maxMagias: 0
  },
  {
    // Amuleto do Guardião de Escudo (Shield Guardian): guarda uma magia até o 4º círculo.
    chave: "guardiao",
    nome: /^spell[- ]storing$|shield[- ]guardian[- ]amulet|amuleto[- ]do[- ]guardi[aã]o|armazenar[- ]magia$/i,
    capacidade: 4, nivelMax: 4, maxMagias: 1
  }
];
export const PADRAO = {capacidade: 5, nivelMax: 3, maxMagias: 0};

/** Modelo que reconhece o item pelo identificador ou pelo nome (ou null). */
export function modeloDe(item) {
  const textos = [item?.system?.identifier ?? "", item?.name ?? "", item?._stats?.compendiumSource ?? ""];
  return MODELOS.find(m => textos.some(x => m.nome.test(x))) ?? null;
}

/** O item guarda magias? Pelo modelo reconhecido ou pela marcação do mestre. */
export function ehAnel(item) {
  if ( !item || (item.type === "spell") || !item.system?.activities ) return false;
  const marcado = flag(item, "ativo");
  if ( marcado === true ) return true;
  if ( marcado === false ) return false;
  return !!modeloDe(item);
}

/** Capacidade do item: o que o mestre configurou, senão o modelo, senão o padrão do Anel. */
export function configDe(item) {
  const base = modeloDe(item) ?? PADRAO;
  const num = (chave, min) => {
    const bruto = flag(item, chave);
    const v = Number(bruto);
    return ((bruto ?? "") !== "") && Number.isFinite(v) && (v >= min) ? v : base[chave];
  };
  return {capacidade: num("capacidade", 1), nivelMax: Math.min(num("nivelMax", 1), 9), maxMagias: num("maxMagias", 0)};
}

export const aneisDe = actor => actor?.items.filter(ehAnel) ?? [];

/** Ids das atividades já usadas que esperam a concentração acabar para sumir. */
export const gastasDe = item => new Set(flag(item, "gastas") ?? []);

/**
 * Atividades "Conjurar" guardadas por este módulo e ainda disponíveis.
 * Atividades "Conjurar" que já vêm no item (de outro sistema ou do próprio compêndio) ficam de fora.
 */
export function guardadas(item) {
  const gastas = gastasDe(item);
  const nossas = flag(item, "info") ?? {};
  return (item.system.activities?.getByType("cast") ?? []).filter(a => (a.id in nossas) && !gastas.has(a.id));
}

export const nivelDe = atividade => Number(atividade.spell?.level) || atividade.cachedSpell?.system.level || 1;
export const ocupado = item => guardadas(item).reduce((soma, a) => soma + nivelDe(a), 0);
export function livre(item) {
  const {capacidade, maxMagias} = configDe(item);
  if ( maxMagias && (guardadas(item).length >= maxMagias) ) return 0;
  return Math.max(capacidade - ocupado(item), 0);
}

/** O anel está ativo para conjurar (sintonizado, quando exige)? */
export const disponivel = item => item.system.magicAvailable !== false;

/**
 * Quem pode mexer no conteúdo do anel (guardar, descartar, abrir o buscador).
 * Precisa ser dono do item; com a configuração "só o mestre" ligada, só o mestre.
 * Conjurar uma magia guardada continua liberado para o dono.
 */
export function podeMexer(anel) {
  if ( !anel?.isOwner ) return false;
  if ( game.user.isGM ) return true;
  let soMestre = false;
  try { soMestre = game.settings.get(ID, "somenteMestre"); } catch(e) { /* configuração ainda não registrada */ }
  return !soMestre;
}

/** Anel e atividade de origem de uma magia da ficha, se ela veio de um anel. */
export function origemDe(spell) {
  const atividade = spell?.getFlag?.("dnd5e", "cachedFor") ? spell.system.linkedActivity : null;
  if ( !atividade || (atividade.type !== "cast") || !ehAnel(atividade.item) ) return null;
  if ( !(atividade.id in (flag(atividade.item, "info") ?? {})) ) return null;
  return {anel: atividade.item, atividade};
}

/* ------------------------------------------------------------------ */
/*  Conjurador                                                         */
/* ------------------------------------------------------------------ */

/** CD, ataque e atributo de conjuração de um personagem (para preencher o buscador). */
export function dadosConjurador(actor) {
  if ( !actor ) return {cd: 13, ataque: 5, atributo: ""};
  const atributo = actor.system.attributes?.spellcasting || "";
  const cd = actor.system.attributes?.spell?.dc ?? 8;
  const mod = atributo ? (actor.system.abilities?.[atributo]?.mod ?? 0) : 0;
  const prof = actor.system.attributes?.prof ?? 0;
  // O dnd5e não guarda o bônus de ataque pronto no ator; refaz a conta como a ficha.
  const bonusGlobal = Number(actor.system.bonuses?.rsak?.attack) || 0;
  return {cd, ataque: mod + prof + bonusGlobal, atributo};
}

/* ------------------------------------------------------------------ */
/*  Guardar, descartar e gastar                                        */
/* ------------------------------------------------------------------ */

/**
 * Guarda uma magia no anel.
 * @param {Item} anel
 * @param {object} dados  {uuid, nivel, cd, ataque, atributo, conjurador}
 */
export async function guardar(anel, {uuid, nivel, cd, ataque, atributo = "", conjurador = ""}) {
  if ( !anel?.isOwner ) throw new Error(t("Aviso.SemPermissao"));
  if ( !podeMexer(anel) ) throw new Error(t("Aviso.SoMestre"));
  const spell = await fromUuid(uuid);
  if ( spell?.type !== "spell" ) throw new Error(t("Aviso.NaoEMagia"));
  const {nivelMax} = configDe(anel);
  const base = spell.system.level ?? 0;
  nivel = Number(nivel) || base;
  if ( (base < 1) || (base > nivelMax) ) throw new Error(t("Aviso.NivelInvalido", {max: nivelMax}));
  if ( (nivel < base) || (nivel > nivelMax) ) throw new Error(t("Aviso.NivelInvalido", {max: nivelMax}));
  const {maxMagias} = configDe(anel);
  if ( maxMagias && (guardadas(anel).length >= maxMagias) ) throw new Error(t("Aviso.Cheio", {n: maxMagias}));
  if ( nivel > livre(anel) ) throw new Error(t("Aviso.SemEspaco", {livre: livre(anel)}));

  // Magia que já está numa ficha aponta para a original do compêndio, se houver.
  const origem = spell.parent ? (spell._stats?.compendiumSource ?? uuid) : uuid;
  const id = foundry.utils.randomID();
  const sort = Math.max(0, ...anel.system.activities.map(a => a.sort ?? 0)) + CONST.SORT_INTEGER_DENSITY;
  const atividade = {
    _id: id,
    type: "cast",
    sort,
    // Escala permitida com teto de 1 círculo: o dnd5e conjura exatamente no círculo guardado
    // (com "não escala" ele ignoraria o círculo maior e conjuraria no círculo base da magia).
    consumption: {spellSlot: false, scaling: {allowed: true, max: "1"}, targets: []},
    spell: {
      uuid: origem,
      level: nivel,
      ability: atributo || "",
      challenge: {override: true, attack: Number(ataque) || 0, save: Number(cd) || 10},
      properties: ["material"],
      spellbook: true
    }
  };
  await anel.update({
    [`system.activities.${id}`]: atividade,
    [`flags.${ID}.info.${id}`]: {conjurador, cd: Number(cd) || 10, ataque: Number(ataque) || 0}
  });
  return anel.system.activities.get(id);
}

/** Remove uma atividade do anel e a cópia da magia na ficha. */
async function apagarAtividade(anel, id) {
  const spell = anel.system.activities.get(id)?.cachedSpell;
  await anel.deleteActivity(id);
  const gastas = gastasDe(anel);
  const mudar = game.release.generation < 14
    ? {[`flags.${ID}.info.-=${id}`]: null}
    : {[`flags.${ID}.info.${id}`]: globalThis._del};
  if ( gastas.delete(id) ) mudar[`flags.${ID}.gastas`] = [...gastas];
  await anel.update(mudar);
  // O dnd5e apaga a cópia sozinho; garante caso não tenha apagado.
  if ( spell && anel.actor?.items.has(spell.id) ) await spell.delete();
}

/** Tira uma magia do anel sem conjurar. */
export async function descartar(anel, id) {
  if ( !podeMexer(anel) ) {
    if ( anel?.isOwner ) ui.notifications.warn(t("Aviso.SoMestre"));
    return;
  }
  await apagarAtividade(anel, id);
}

const concentradoEm = (actor, spell) => actor?.effects.some(e =>
  e.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING) && (e.getFlag("dnd5e", "item")?.id === spell.id));

/**
 * Depois de conjurar uma magia do anel: ela sai da lista; se não houver concentração, some de vez.
 */
export async function gastar(atividade, resultados) {
  const anel = atividade.item;
  const spell = atividade.cachedSpell;
  const actor = anel.actor;

  // O cartão do chat continua funcionando (dano, salvamento) mesmo depois que a cópia some.
  const mensagem = resultados?.message;
  if ( spell && (mensagem instanceof foundry.documents.BaseChatMessage) && mensagem.isOwner ) {
    // A cópia guardada no cartão já leva a CD e o ataque do conjurador original fixos,
    // porque o encantamento do dnd5e não é reaplicado num item refeito a partir do chat.
    const dados = spell.toObject();
    const {attack, save, override} = atividade.spell.challenge;
    for ( const a of Object.values(dados.system.activities ?? {}) ) {
      if ( override && save && a.save?.dc ) a.save.dc = {...a.save.dc, calculation: "", formula: String(save)};
      if ( override && attack && a.attack ) Object.assign(a.attack, {flat: true, bonus: String(attack)});
    }
    await mensagem.update({"flags.dnd5e.item.data": dados}).catch(() => null);
  }

  if ( spell && concentradoEm(actor, spell) ) {
    const gastas = gastasDe(anel);
    gastas.add(atividade.id);
    await anel.update({[`flags.${ID}.gastas`]: [...gastas]});
  } else {
    await apagarAtividade(anel, atividade.id);
  }
  ui.notifications.info(t("Aviso.Gasta", {magia: spell?.name ?? atividade.name, anel: anel.name}));
}

/** Apaga as magias gastas que não têm mais concentração ativa. */
export async function limpar(actor) {
  for ( const anel of aneisDe(actor) ) {
    if ( !anel.isOwner ) continue;
    for ( const id of gastasDe(anel) ) {
      const spell = anel.system.activities.get(id)?.cachedSpell;
      if ( !spell || !concentradoEm(actor, spell) ) await apagarAtividade(anel, id);
    }
  }
}

/** Quem deve fazer a limpeza: o mestre ativo ou, sem mestre, o dono conectado. */
export function souResponsavel(actor) {
  if ( game.users.activeGM ) return game.users.activeGM.isSelf;
  return actor?.isOwner ?? false;
}
