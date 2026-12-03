// Arcano Rings & Runes — buscador de magias permitidas para guardar no anel.

import * as nucleo from "./anel.mjs";
import {assinaturaHTML, LOGO} from "./assinatura.mjs";

const {ID, t} = nucleo;
const {ApplicationV2} = foundry.applications.api;
const mod = n => (Number(n) >= 0 ? `+${Number(n)}` : `${Number(n)}`);
const esc = foundry.utils.escapeHTML ?? (s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`));

/* ------------------------------------------------------------------ */
/*  Índice de magias (compêndios + mundo), montado uma vez por sessão   */
/* ------------------------------------------------------------------ */

let indice = null;

async function carregarIndice() {
  if ( indice ) return indice;
  const lista = [];
  const somar = (e, uuid, fonte) => {
    if ( e.type !== "spell" ) return;
    const nivel = Number(foundry.utils.getProperty(e, "system.level")) || 0;
    if ( nivel < 1 ) return;
    lista.push({
      uuid, fonte, nivel,
      nome: e.name,
      img: e.img || "icons/svg/book.svg",
      escola: foundry.utils.getProperty(e, "system.school") ?? ""
    });
  };
  // Compêndios com o mesmo nome ("Spells") ganham o nome do livro/módulo para dar para distinguir.
  const packs = game.packs.filter(p => (p.documentName === "Item") && p.visible);
  const repetidos = new Set(packs.map(p => p.title).filter((x, i, l) => l.indexOf(x) !== i));
  const nomeFonte = pack => {
    if ( !repetidos.has(pack.title) ) return pack.title;
    const {packageType, packageName} = pack.metadata;
    const dono = packageType === "system" ? game.system.title
      : (game.modules.get(packageName)?.title ?? packageName);
    return `${pack.title} — ${dono}`;
  };
  for ( const pack of packs ) {
    try {
      const idx = await pack.getIndex({fields: ["system.level", "system.school"]});
      for ( const e of idx ) somar(e, e.uuid ?? pack.getUuid(e._id), nomeFonte(pack));
    } catch(e) { console.warn(`${ID} | compêndio ignorado: ${pack.collection}`, e); }
  }
  for ( const item of game.items ) if ( item.visible ) somar(item, item.uuid, t("Buscador.Mundo"));
  lista.sort((a, b) => a.nome.localeCompare(b.nome, game.i18n.lang) || (a.nivel - b.nivel));
  indice = lista;
  return indice;
}

Hooks.on("createItem", item => { if ( !item.parent && (item.type === "spell") ) indice = null; });

/** Magias da ficha de um personagem (para "só magias do conjurador"). */
function magiasDaFicha(actor) {
  if ( !actor ) return [];
  return actor.items.filter(i => (i.type === "spell") && !i.getFlag("dnd5e", "cachedFor") && (i.system.level >= 1))
    .map(i => ({
      uuid: i.uuid, nome: i.name, img: i.img, nivel: i.system.level, escola: i.system.school,
      fonte: actor.name
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, game.i18n.lang));
}

/** Quem pode aparecer como conjurador original. */
function conjuradores(dono) {
  const lista = game.actors.filter(a => a.visible && (a.testUserPermission(game.user, "OBSERVER"))
    && ((a.type === "character") || (game.user.isGM && (a.type === "npc")))
    && (a.system.attributes?.spellcasting || (a.system.attributes?.spell?.level > 0)));
  if ( dono && !lista.includes(dono) ) lista.unshift(dono);
  return lista.sort((a, b) => (a === dono ? -1 : b === dono ? 1 : a.name.localeCompare(b.name, game.i18n.lang)));
}

/* ------------------------------------------------------------------ */
/*  Janela                                                             */
/* ------------------------------------------------------------------ */

export class Buscador extends ApplicationV2 {
  constructor(anel, opcoes = {}) {
    super({id: `aanel-buscador-${anel.uuid.replaceAll(".", "-")}`, ...opcoes});
    this.anel = anel;
    this.escolhida = null;
    const dono = anel.actor;
    const conjurador = (dono?.system.attributes?.spellcasting || dono?.system.attributes?.spell?.level) ? dono : null;
    this.estado = {
      conjuradorId: conjurador?.id ?? "",
      ...nucleo.dadosConjurador(conjurador),
      busca: "",
      niveis: new Set(),
      soFicha: false,
      preUuid: opcoes.uuid ?? null
    };
  }

  static DEFAULT_OPTIONS = {
    classes: ["aanel", "aanel-buscador"],
    tag: "div",
    window: {icon: "fa-solid fa-ring", resizable: true},
    position: {width: 860, height: 660}
  };

  get title() {
    return t("Buscador.Titulo", {anel: this.anel.name});
  }

  /** Abre (ou traz para frente) o buscador de um anel. */
  static abrir(anel, opcoes = {}) {
    if ( !nucleo.podeMexer(anel) ) {
      ui.notifications.warn(t(anel?.isOwner ? "Aviso.SoMestre" : "Aviso.SemPermissao"));
      return null;
    }
    const id = `aanel-buscador-${anel.uuid.replaceAll(".", "-")}`;
    const aberto = foundry.applications.instances.get(id);
    if ( aberto ) {
      if ( opcoes.uuid ) aberto.escolher(opcoes.uuid);
      return aberto.bringToFront?.() ?? aberto.render({force: true});
    }
    return new this(anel, opcoes).render({force: true});
  }

  /* ---------------------------------------------------------------- */

  async _renderHTML() {
    await carregarIndice();
    const {capacidade, nivelMax, maxMagias} = nucleo.configDe(this.anel);
    const ocupado = nucleo.ocupado(this.anel);
    const livre = nucleo.livre(this.anel);
    const pips = Array.fromRange(capacidade, 1)
      .map(n => `<span class="aanel-pip${n <= ocupado ? " cheio" : ""}"></span>`).join("");
    const dono = this.anel.actor;
    const opcoesConj = conjuradores(dono).map(a =>
      `<option value="${a.id}"${a.id === this.estado.conjuradorId ? " selected" : ""}>${esc(a.name)}</option>`).join("");
    const atributos = Object.entries(CONFIG.DND5E.abilities).map(([k, v]) =>
      `<option value="${k}"${k === this.estado.atributo ? " selected" : ""}>${esc(v.abbreviation?.toUpperCase?.() ?? v.label)}</option>`).join("");
    const chips = Array.fromRange(nivelMax, 1).map(n => `
      <button type="button" class="aanel-chip aanel-nivel${this.estado.niveis.has(n) ? " ativo" : ""}" data-nivel="${n}"
              aria-pressed="${this.estado.niveis.has(n)}">${esc(CONFIG.DND5E.spellLevels[n] ?? n)}</button>`).join("");
    const guardadas = nucleo.guardadas(this.anel).map((a, i) => {
      const info = nucleo.flag(this.anel, `info.${a.id}`) ?? {};
      const nome = a.cachedSpell?.name ?? a.name;
      return `<li class="aanel-ficha" data-atividade="${a.id}">
        <img src="${esc(a.cachedSpell?.img ?? a.img)}" alt="">
        <div class="aanel-ficha-texto">
          <span class="nome">${esc(nome)}</span>
          <span class="meta">${t("CirculoCurto", {n: nucleo.nivelDe(a)})} · ${t("CD")} ${info.cd ?? a.spell.challenge.save}
            · ${mod(info.ataque ?? a.spell.challenge.attack)}</span>
          ${info.conjurador ? `<span class="quem">${esc(info.conjurador)}</span>` : ""}
        </div>
        <button type="button" class="aanel-descartar" data-tooltip="${esc(t("Descartar"))}"
                aria-label="${esc(t("Descartar"))}"><i class="fa-solid fa-xmark" inert></i></button></li>`;
    }).join("");
    const nota = maxMagias === 1 ? t("NotaUma", {max: nivelMax})
      : t("NotaCapacidade", {total: capacidade, max: nivelMax});

    return `
    <div class="aanel-corpo">
      <aside class="aanel-lado">
        <div class="aanel-marca">
          <img src="${LOGO}" alt="Arcano Lab">
          <div class="aanel-wordmark">Rings <em>&amp; Runes</em><small>Arcano Lab</small></div>
        </div>

        <section class="aanel-bloco aanel-capacidade" data-tooltip="${esc(t("CapacidadeDica", {max: nivelMax}))}">
          <div class="aanel-rotulo">${t("Capacidade")}</div>
          <div class="aanel-pips">${pips}</div>
          <div class="aanel-capacidade-valor"><b>${livre}</b> ${t("LivresDe", {total: capacidade})}</div>
        </section>

        <section class="aanel-bloco">
          <div class="aanel-rotulo">${t("NoAnel")}</div>
          ${guardadas ? `<ol class="aanel-guardadas">${guardadas}</ol>` : `<p class="aanel-vazio">${t("NadaGuardado")}</p>`}
        </section>

        <div class="aanel-lado-pe">${assinaturaHTML()}</div>
      </aside>

      <main class="aanel-pagina">
        <header class="aanel-cabeca">
          <div>
            <div class="aanel-kicker">${t("Kicker")}</div>
            <h2 class="aanel-titulo">${esc(this.anel.name)}</h2>
          </div>
          <span class="aanel-nota">${esc(nota)}</span>
        </header>

        <fieldset class="aanel-conjurador">
          <legend>${t("Conjurador")}</legend>
          <select name="conjurador" aria-label="${esc(t("Conjurador"))}">
            <option value=""${this.estado.conjuradorId ? "" : " selected"}>${t("Manual")}</option>${opcoesConj}
          </select>
          <label><span>${t("CD")}</span><input type="number" name="cd" value="${this.estado.cd}" min="1" max="40" step="1"></label>
          <label><span>${t("Ataque")}</span><input type="number" name="ataque" value="${this.estado.ataque}" min="-5" max="25" step="1"></label>
          <label><span>${t("Atributo")}</span><select name="atributo"><option value=""></option>${atributos}</select></label>
        </fieldset>

        <div class="aanel-filtros">
          <div class="aanel-busca">
            <i class="fa-solid fa-magnifying-glass" inert></i>
            <input type="search" name="busca" value="${esc(this.estado.busca)}" placeholder="${esc(t("Buscar"))}"
                   autocomplete="off" spellcheck="false">
          </div>
          <div class="aanel-chips">${chips}
            <label class="aanel-chip aanel-soficha${this.estado.soFicha ? " ativo" : ""}">
              <input type="checkbox" name="soFicha"${this.estado.soFicha ? " checked" : ""}> ${t("SoFicha")}</label>
          </div>
        </div>

        <ol class="aanel-lista" role="listbox" aria-label="${esc(t("Magias"))}"></ol>

        <footer class="aanel-rodape">
          <span class="aanel-escolhida">${t("NenhumaEscolhida")}</span>
          <label class="aanel-nivel-guardar">${t("Nivel")} <select name="nivelGuardar" disabled></select></label>
          <button type="button" class="aanel-btn aanel-guardar" disabled><i class="fa-solid fa-ring" inert></i> ${t("Guardar")}</button>
        </footer>
      </main>
    </div>`;
  }

  _replaceHTML(resultado, conteudo) {
    conteudo.innerHTML = resultado;
  }

  _onRender(contexto, opcoes) {
    const el = this.element;
    const q = s => el.querySelector(s);

    q("[name=busca]").addEventListener("input", ev => { this.estado.busca = ev.target.value; this.#desenharLista(); });
    el.querySelectorAll(".aanel-nivel").forEach(b => b.addEventListener("click", () => {
      const n = Number(b.dataset.nivel);
      if ( this.estado.niveis.has(n) ) this.estado.niveis.delete(n); else this.estado.niveis.add(n);
      b.classList.toggle("ativo", this.estado.niveis.has(n));
      b.setAttribute("aria-pressed", this.estado.niveis.has(n));
      this.#desenharLista();
    }));
    q("[name=soFicha]").addEventListener("change", ev => {
      this.estado.soFicha = ev.target.checked;
      ev.target.closest(".aanel-soficha")?.classList.toggle("ativo", ev.target.checked);
      this.#desenharLista();
    });
    q("[name=conjurador]").addEventListener("change", ev => {
      this.estado.conjuradorId = ev.target.value;
      const actor = game.actors.get(ev.target.value);
      if ( actor ) {
        Object.assign(this.estado, nucleo.dadosConjurador(actor));
        q("[name=cd]").value = this.estado.cd;
        q("[name=ataque]").value = this.estado.ataque;
        q("[name=atributo]").value = this.estado.atributo;
      }
      this.#desenharLista();
    });
    for ( const nome of ["cd", "ataque", "atributo"] ) {
      q(`[name=${nome}]`).addEventListener("change", ev => {
        this.estado[nome] = nome === "atributo" ? ev.target.value : Number(ev.target.value);
      });
    }
    q(".aanel-lista").addEventListener("click", ev => {
      const li = ev.target.closest("li[data-uuid]");
      if ( li && !li.classList.contains("bloqueada") ) this.escolher(li.dataset.uuid);
    });
    q(".aanel-lista").addEventListener("dblclick", ev => {
      const li = ev.target.closest("li[data-uuid]");
      if ( li && !li.classList.contains("bloqueada") ) { this.escolher(li.dataset.uuid); this.#guardar(); }
    });
    q(".aanel-guardar").addEventListener("click", () => this.#guardar());
    el.querySelectorAll(".aanel-descartar").forEach(b => b.addEventListener("click", async ev => {
      const id = ev.currentTarget.closest("[data-atividade]").dataset.atividade;
      await nucleo.descartar(this.anel, id);
      this.render();
    }));

    this.#desenharLista();
    if ( this.estado.preUuid ) { this.escolher(this.estado.preUuid); this.estado.preUuid = null; }
    q("[name=busca]").focus();
  }

  /* ---------------------------------------------------------------- */

  #fonte() {
    if ( this.estado.soFicha ) return magiasDaFicha(game.actors.get(this.estado.conjuradorId) ?? this.anel.actor);
    return indice ?? [];
  }

  #desenharLista() {
    const lista = this.element?.querySelector(".aanel-lista");
    if ( !lista ) return;
    const {nivelMax} = nucleo.configDe(this.anel);
    const livre = nucleo.livre(this.anel);
    const termo = this.estado.busca.trim().toLocaleLowerCase(game.i18n.lang)
      .normalize("NFD").replace(/\p{Diacritic}/gu, "");
    const niveis = this.estado.niveis;
    const achadas = this.#fonte().filter(m => (m.nivel <= nivelMax)
      && (!niveis.size || niveis.has(m.nivel))
      && (!termo || m.nome.toLocaleLowerCase(game.i18n.lang).normalize("NFD").replace(/\p{Diacritic}/gu, "")
        .includes(termo)));
    const LIMITE = 250;
    const linhas = achadas.slice(0, LIMITE).map(m => {
      const bloqueada = m.nivel > livre;
      const escola = CONFIG.DND5E.spellSchools[m.escola]?.label ?? "";
      return `<li data-uuid="${esc(m.uuid)}" role="option" class="${bloqueada ? "bloqueada" : ""}${
        this.escolhida?.uuid === m.uuid ? " escolhida" : ""}" ${bloqueada
        ? `data-tooltip="${esc(t("SemEspacoCurto"))}"` : ""} aria-selected="${this.escolhida?.uuid === m.uuid}">
        <img src="${esc(m.img)}" alt="">
        <span class="nome">${esc(m.nome)}</span>
        <span class="meta">${escola ? esc(escola) : "&nbsp;"} <span class="fonte">· ${esc(m.fonte)}</span></span>
        <span class="aanel-circulo" data-tooltip="${esc(CONFIG.DND5E.spellLevels[m.nivel] ?? m.nivel)}">${m.nivel}</span></li>`;
    });
    if ( achadas.length > LIMITE ) linhas.push(`<li class="aanel-mais">${t("Mais", {n: achadas.length - LIMITE})}</li>`);
    lista.innerHTML = linhas.join("") || `<li class="aanel-mais">${t("NadaAchado")}</li>`;
  }

  /** Marca uma magia como escolhida e oferece os níveis possíveis. */
  escolher(uuid) {
    const m = this.#fonte().find(x => x.uuid === uuid) ?? indice?.find(x => x.uuid === uuid)
      ?? magiasDaFicha(this.anel.actor).find(x => x.uuid === uuid);
    const el = this.element;
    if ( !m || !el ) return;
    this.escolhida = m;
    el.querySelectorAll(".aanel-lista li").forEach(li => {
      const sim = li.dataset.uuid === uuid;
      li.classList.toggle("escolhida", sim);
      li.setAttribute("aria-selected", sim);
    });
    const {nivelMax} = nucleo.configDe(this.anel);
    const teto = Math.min(nivelMax, nucleo.livre(this.anel));
    const select = el.querySelector("[name=nivelGuardar]");
    select.innerHTML = Array.fromRange(Math.max(teto - m.nivel + 1, 0), m.nivel)
      .map(n => `<option value="${n}">${esc(CONFIG.DND5E.spellLevels[n] ?? n)}</option>`).join("");
    const pode = m.nivel <= teto;
    select.disabled = !pode;
    el.querySelector(".aanel-guardar").disabled = !pode;
    el.querySelector(".aanel-escolhida").textContent = pode ? m.nome : `${m.nome} — ${t("SemEspacoCurto")}`;
  }

  async #guardar() {
    const m = this.escolhida;
    if ( !m ) return;
    const el = this.element;
    const conjurador = game.actors.get(this.estado.conjuradorId)?.name ?? "";
    try {
      el.querySelector(".aanel-guardar").disabled = true;
      await nucleo.guardar(this.anel, {
        uuid: m.uuid,
        nivel: Number(el.querySelector("[name=nivelGuardar]").value) || m.nivel,
        cd: Number(el.querySelector("[name=cd]").value),
        ataque: Number(el.querySelector("[name=ataque]").value),
        atributo: el.querySelector("[name=atributo]").value,
        conjurador
      });
      ui.notifications.info(t("Aviso.Guardada", {magia: m.nome, anel: this.anel.name}));
      this.escolhida = null;
      this.render();
    } catch(e) {
      ui.notifications.warn(e.message);
      console.error(`${ID} |`, e);
      el.querySelector(".aanel-guardar").disabled = false;
    }
  }
}
