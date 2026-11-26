// Arcano Rings & Runes — assinatura Arcano Lab com link do Patreon (buscador, configuração, configurações).

import {ID, t} from "./anel.mjs";

export const PATREON = "https://www.patreon.com/arcanolab";
export const LOGO = `modules/${ID}/assets/arcanolab.svg`;
const esc = foundry.utils.escapeHTML ?? (s => String(s));

/** Cartão compacto "Arcano Lab" + botão do Patreon. */
export const assinaturaHTML = () => `
  <footer class="aanel-assinatura">
    <div class="aanel-assinatura-marca">
      <img src="${LOGO}" alt="Arcano Lab">
      <div>
        <strong>Arcano <em>Rings &amp; Runes</em></strong>
        <span>${esc(t("Assinatura.by"))}</span>
      </div>
    </div>
    <p class="aanel-assinatura-nota">${esc(t("Assinatura.tagline"))}</p>
    <a class="aanel-patreon" href="${PATREON}" target="_blank" rel="noopener">
      <i class="fa-brands fa-patreon" inert></i> ${esc(t("Assinatura.cta"))}
    </a>
  </footer>`;

/** Põe a assinatura no fim da seção do módulo nas Configurações do Jogo. */
export function assinarConfiguracoes(app, elemento) {
  const raiz = elemento instanceof HTMLElement ? elemento : elemento?.[0];
  const campo = raiz?.querySelector(`[name="${ID}.idioma"]`);
  if ( !campo ) return;
  const caixa = campo.closest(".tab[data-tab]") ?? campo.closest("section") ?? campo.closest(".form-group")?.parentElement;
  if ( !caixa || caixa.querySelector(".aanel-assinatura") ) return;
  const div = document.createElement("div");
  div.className = "aanel aanel-cfg-assinatura";
  div.innerHTML = assinaturaHTML();
  caixa.append(div);
}
