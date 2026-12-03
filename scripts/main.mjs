// Arcano Rings & Runes — configurações, ficha do dnd5e, menu de contexto e ganchos de uso.

import * as nucleo from "./anel.mjs";
import {Buscador} from "./buscador.mjs";
import {assinaturaHTML, assinarConfiguracoes} from "./assinatura.mjs";

const {ID, t} = nucleo;
const esc = foundry.utils.escapeHTML ?? (s => String(s));

/** Traduz nome, dica e opções das configurações no idioma do módulo. */
function renomearConfiguracoes() {
  for ( const [id, cfg] of game.settings.settings ) {
    if ( !id.startsWith(`${ID}.`) ) continue;
    if ( cfg._aNome === undefined ) { cfg._aNome = cfg.name; cfg._aDica = cfg.hint; }
    cfg.name = cfg._aNome ? nucleo.traduzir(cfg._aNome) : cfg._aNome;
    cfg.hint = cfg._aDica ? nucleo.traduzir(cfg._aDica) : cfg._aDica;
  }
  const idioma = game.settings.settings.get(`${ID}.idioma`);
  if ( idioma ) idioma.choices = {...nucleo.IDIOMAS, auto: t("Idioma.auto")};
}

/* ------------------------------------------------------------------ */
/*  Ficha: seção própria para cada anel na aba de magias               */
/* ------------------------------------------------------------------ */

const chaveSecao = anel => `arcano-anel-${anel.id}`;

function instalarFicha() {
  const Base = dnd5e.applications.actor.BaseActorSheet;
  const original = Base.prototype._prepareSpellbook;
  Base.prototype._prepareSpellbook = function(context) {
    const livro = original.call(this, context);
    try { reorganizar(this, livro); }
    catch(e) { console.error(`${ID} |`, e); }
    return livro;
  };
}

function reorganizar(ficha, livro) {
  const aneis = nucleo.aneisDe(ficha.actor);
  if ( !aneis.length ) return;
  const doAnel = spell => !!nucleo.origemDe(spell);
  let colunas;
  for ( const [chave, secao] of Object.entries(livro) ) {
    colunas ??= secao.columns;
    secao.items = secao.items.filter(s => !doAnel(s));
    if ( (chave === "item") && !secao.items.length ) delete livro[chave];
  }
  colunas ??= customElements.get(ficha.options.elements.inventory).mapColumns([
    "school", "time", "range", "target", "roll", {id: "uses", order: 650, priority: 300},
    {id: "formula", priority: 200}, "controls"
  ]);
  aneis.forEach((anel, i) => {
    const ativo = nucleo.disponivel(anel);
    const itens = ativo ? nucleo.guardadas(anel).map(a => a.cachedSpell).filter(_ => _) : [];
    const {capacidade} = nucleo.configDe(anel);
    let rotulo = `${anel.name} (${nucleo.ocupado(anel)}/${capacidade})`;
    if ( !ativo ) rotulo += ` — ${t("NaoSintonizado")}`;
    livro[chaveSecao(anel)] = {
      label: rotulo,
      columns: colunas,
      order: 900 + i,
      usesSlots: false,
      id: chaveSecao(anel),
      slot: chaveSecao(anel),
      items: itens,
      minWidth: 220,
      draggable: false,
      dataset: {type: "spell", arcanoAnel: anel.id}
    };
  });
}

/** Depois que a ficha desenha: capacidade, botão de buscar e soltar magia arrastada na seção. */
function aoDesenharFicha(ficha, elemento) {
  const actor = ficha.actor;
  if ( !actor ) return;
  const raiz = elemento ?? ficha.element;
  for ( const anel of nucleo.aneisDe(actor) ) {
    const secao = raiz.querySelector(`.items-section[data-arcano-anel="${anel.id}"]`);
    if ( !secao || secao.dataset.aanelPronto ) continue;
    secao.dataset.aanelPronto = "1";
    secao.classList.add("aanel-secao");
    const cabecalho = secao.querySelector(".items-header");

    // Capacidade em níveis, no mesmo lugar onde a ficha mostra os espaços de magia.
    const {capacidade} = nucleo.configDe(anel);
    const ocupado = nucleo.ocupado(anel);
    const pips = document.createElement("div");
    pips.className = "pips aanel-pips-ficha";
    pips.dataset.tooltip = t("CapacidadeFicha", {ocupado, total: capacidade});
    for ( let n = 1; n <= capacidade; n++ ) {
      const pip = document.createElement("span");
      pip.className = `pip${n <= ocupado ? " filled" : ""}`;
      pip.innerHTML = '<dnd5e-icon src="systems/dnd5e/icons/svg/spell-slot.svg"></dnd5e-icon>';
      pips.append(pip);
    }
    cabecalho?.insertAdjacentElement("afterend", pips);

    if ( nucleo.podeMexer(anel) ) {
      const botao = document.createElement("button");
      Object.assign(botao, {type: "button", className: "unbutton config-button aanel-abrir always-interactive"});
      botao.ariaLabel = t("Armazenar");
      botao.dataset.tooltip = t("Armazenar");
      botao.innerHTML = '<i class="fa-solid fa-plus" inert></i>';
      botao.addEventListener("click", ev => { ev.preventDefault(); ev.stopPropagation(); Buscador.abrir(anel); });
      cabecalho?.append(botao);

      // Arrastar uma magia (compêndio, mundo ou outra ficha) para a seção abre o buscador já com ela.
      secao.addEventListener("drop", ev => {
        const dados = foundry.applications.ux.TextEditor.implementation.getDragEventData(ev);
        if ( dados?.type !== "Item" || !dados.uuid ) return;
        const item = fromUuidSync(dados.uuid, {strict: false});
        if ( item && (item.type !== "spell") ) return;
        if ( item?.getFlag?.("dnd5e", "cachedFor") ) return;
        ev.preventDefault();
        ev.stopImmediatePropagation();
        Buscador.abrir(anel, {uuid: dados.uuid});
      }, {capture: true});
    }

    if ( !secao.querySelector(".item-list > *, .item-list li, [data-item-id]") ) {
      const vazio = document.createElement("p");
      vazio.className = "aanel-vazio-ficha";
      vazio.textContent = !nucleo.disponivel(anel) ? t("SintonizeDica")
        : nucleo.podeMexer(anel) ? t("NadaGuardadoFicha") : t("NadaGuardadoSoMestre");
      secao.append(vazio);
    }
  }
}

/* ------------------------------------------------------------------ */
/*  Menu de contexto                                                   */
/* ------------------------------------------------------------------ */

function aoMenuDoItem(item, opcoes) {
  // Magia vinda do anel: descartar sem conjurar.
  const origem = nucleo.origemDe(item);
  if ( origem ) {
    opcoes.push({
      name: t("Descartar"),
      icon: '<i class="fa-solid fa-ring fa-fw"></i>',
      condition: () => nucleo.podeMexer(origem.anel),
      callback: () => nucleo.descartar(origem.anel, origem.atividade.id),
      group: "action"
    });
    return;
  }
  if ( (item.type === "spell") || !item.system?.activities ) return;
  if ( nucleo.ehAnel(item) ) {
    opcoes.push({
      name: t("Armazenar"),
      icon: '<i class="fa-solid fa-ring fa-fw"></i>',
      condition: () => item.isEmbedded && nucleo.podeMexer(item),
      callback: () => Buscador.abrir(item),
      group: "action"
    });
  }
  // O mestre decide quais itens guardam magias e quanto cabe (além dos reconhecidos sozinhos).
  opcoes.push({
    name: t("Configurar"),
    icon: '<i class="fa-solid fa-wand-sparkles fa-fw"></i>',
    condition: () => game.user.isGM,
    callback: () => configurar(item),
    group: "state"
  });
}

/** Janela do mestre: este item guarda magias? Quanto cabe? */
async function configurar(item) {
  const {capacidade, nivelMax, maxMagias} = nucleo.configDe(item);
  const modelo = nucleo.modeloDe(item);
  const ativo = nucleo.ehAnel(item);
  const campo = (nome, valor, min, max, rotulo, dica) => `
    <div class="form-group">
      <label for="aanel-cfg-${nome}">${esc(rotulo)}</label>
      <div class="form-fields"><input id="aanel-cfg-${nome}" type="number" name="${nome}" value="${valor}"
        min="${min}" max="${max}" step="1"></div>
      ${dica ? `<p class="hint">${esc(dica)}</p>` : ""}
    </div>`;
  const conteudo = `
    <div class="aanel aanel-config-corpo">
      <p>${esc(modelo ? t("ConfigReconhecido") : t("ConfigManual"))}</p>
      <div class="form-group">
        <label for="aanel-cfg-ativo">${esc(t("Marcar"))}</label>
        <div class="form-fields"><input id="aanel-cfg-ativo" type="checkbox" name="ativo"${ativo ? " checked" : ""}></div>
      </div>
      ${campo("capacidade", capacidade, 1, 45, t("ConfigCapacidade"), t("ConfigCapacidadeDica"))}
      ${campo("nivelMax", nivelMax, 1, 9, t("ConfigNivelMax"))}
      ${campo("maxMagias", maxMagias, 0, 20, t("ConfigMaxMagias"), t("ConfigMaxMagiasDica"))}
      ${assinaturaHTML()}
    </div>`;
  const dados = await foundry.applications.api.DialogV2.input({
    window: {title: t("ConfigTitulo", {item: item.name}), icon: "fa-solid fa-wand-sparkles"},
    classes: ["aanel", "aanel-config"],
    position: {width: 420},
    content: conteudo,
    ok: {label: t("Salvar"), icon: "fa-solid fa-floppy-disk"}
  }).catch(() => null);
  if ( !dados ) return;

  const querAtivo = !!dados.ativo;
  if ( !querAtivo && ativo && nucleo.guardadas(item).length ) {
    const ok = await foundry.applications.api.DialogV2.confirm({
      window: {title: item.name}, content: `<p>${esc(t("DesmarcarAviso"))}</p>`
    });
    if ( !ok ) return;
    for ( const a of nucleo.guardadas(item) ) await nucleo.descartar(item, a.id);
  }
  await item.update({
    [`flags.${ID}.ativo`]: querAtivo === !!modelo ? null : querAtivo,
    [`flags.${ID}.capacidade`]: Number(dados.capacidade) || capacidade,
    [`flags.${ID}.nivelMax`]: Math.min(Number(dados.nivelMax) || nivelMax, 9),
    [`flags.${ID}.maxMagias`]: Math.max(Number(dados.maxMagias) || 0, 0)
  });
}

/* ------------------------------------------------------------------ */
/*  Registro                                                           */
/* ------------------------------------------------------------------ */

Hooks.once("init", () => {
  game.settings.register(ID, "idioma", {
    name: "AANEL.Config.Idioma",
    hint: "AANEL.Config.IdiomaDica",
    scope: "client",
    config: true,
    type: String,
    default: "auto",
    choices: nucleo.IDIOMAS,
    requiresReload: true
  });
  game.settings.register(ID, "somenteMestre", {
    name: "AANEL.Config.SomenteMestre",
    hint: "AANEL.Config.SomenteMestreDica",
    scope: "world",
    config: true,
    type: Boolean,
    default: false,
    // a ficha aberta redesenha para mostrar ou esconder o botão + na hora
    onChange: () => Object.values(ui.windows ?? {}).concat([...foundry.applications.instances.values()])
      .forEach(app => { if ( app.actor && app.rendered ) app.render(); })
  });

  game.modules.get(ID).api = {
    /** api.abrir(item) — abre o buscador do anel. */
    abrir: (anel, opcoes) => Buscador.abrir(anel, opcoes),
    /** api.guardar(item, {uuid, nivel, cd, ataque, atributo, conjurador}) */
    guardar: nucleo.guardar,
    descartar: nucleo.descartar,
    guardadas: nucleo.guardadas,
    aneis: nucleo.aneisDe,
    ehAnel: nucleo.ehAnel,
    limpar: nucleo.limpar
  };
});

Hooks.once("setup", () => {
  if ( game.system.id !== "dnd5e" ) return;
  instalarFicha();
});

Hooks.once("i18nInit", async () => {
  renomearConfiguracoes();
  await nucleo.carregarIdioma();
  renomearConfiguracoes();
});

Hooks.on("renderBaseActorSheet", (ficha, elemento) => {
  try { aoDesenharFicha(ficha, elemento); }
  catch(e) { console.error(`${ID} |`, e); }
});

Hooks.on("dnd5e.getItemContextOptions", aoMenuDoItem);
Hooks.on("renderSettingsConfig", assinarConfiguracoes);

// Conjurou uma magia guardada (pela ficha, pelo anel ou por macro): ela é gasta.
// O gancho vem da atividade da própria magia; a cópia da magia aponta para a atividade do anel.
Hooks.on("dnd5e.postUseActivity", (atividade, uso, resultados) => {
  const origem = nucleo.origemDe(atividade.item);
  if ( !origem || !atividade.item.isOwner ) return;
  nucleo.gastar(origem.atividade, resultados).catch(e => console.error(`${ID} |`, e));
});

// Concentração de uma magia gasta acabou: agora ela pode sumir de vez.
Hooks.on("deleteActiveEffect", (efeito, opcoes, idUsuario) => {
  const actor = efeito.parent;
  if ( !(actor instanceof Actor) || !efeito.statuses?.has(CONFIG.specialStatusEffects.CONCENTRATING) ) return;
  if ( !nucleo.aneisDe(actor).some(a => nucleo.gastasDe(a).size) ) return;
  // Quem encerrou a concentração limpa; se essa pessoa não for dona da ficha, o mestre ativo limpa.
  const autor = game.users.get(idUsuario);
  const autorPode = autor?.active && actor.testUserPermission(autor, "OWNER");
  if ( autorPode ? (idUsuario !== game.user.id) : !nucleo.souResponsavel(actor) ) return;
  nucleo.limpar(actor).catch(e => console.error(`${ID} |`, e));
});

// Ficha que mudou o anel: redesenha a aba (capacidade e lista).
Hooks.on("updateItem", item => {
  if ( !nucleo.ehAnel(item) && !foundry.utils.hasProperty(item, `flags.${ID}`) ) return;
  for ( const app of foundry.applications.instances.values() ) {
    if ( (app instanceof Buscador) && (app.anel === item) && app.rendered ) app.render();
  }
});

Hooks.once("ready", async () => {
  if ( game.system.id !== "dnd5e" ) {
    console.warn(`${ID} | este módulo funciona só com o sistema dnd5e.`);
    return;
  }
  // Sobras de uma sessão anterior (magias gastas cuja concentração já acabou).
  for ( const actor of game.actors ) {
    if ( !nucleo.souResponsavel(actor) ) continue;
    if ( nucleo.aneisDe(actor).some(a => nucleo.gastasDe(a).size) ) {
      await nucleo.limpar(actor).catch(e => console.error(`${ID} |`, e));
    }
  }
  console.log(`${ID} | pronto`);
});
