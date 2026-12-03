# Arcano Rings & Runes

[![Watch the full demo on YouTube (1:44)](docs/video-thumb.jpg)](https://www.youtube.com/watch?v=1m5_GnioqVc)

▶️ [Watch the demo on YouTube](https://www.youtube.com/watch?v=1m5_GnioqVc): real Foundry footage of storing spells, casting them, storing a spell above its level, discarding, and setting up any item as a spell-storing item.

**The Ring of Spell Storing, done right.** A free module for **D&D 5e (5.3+)** on **Foundry VTT v14**, by [Arcano Lab](https://www.patreon.com/arcanolab).

Store a spell in the ring, keep the original caster's DC and attack bonus with it, and cast it later from the sheet. No spell slot is spent, and the spell leaves the ring once it's cast.

![Casting a stored Fireball: the card keeps DC 15, the damage rolls, and the ring frees the space](docs/demo-cast.gif)

## Why

The wizard in my group found a Ring of Spell Storing, and we were tracking it in the item description: "Fireball, 3rd level, DC 15, cast by Elara". Every time someone used it, the DC had to be fixed by hand, the line erased, and nobody could spend a spell slot by mistake. This module makes the ring work on the sheet, the same way the rest of D&D 5e does.

## Features

### Its own list on the sheet
![The ring's own list in the Spells tab](docs/01-ring-on-the-sheet.jpg)

- Each spell-storing item gets its own section in the **Spells** tab, named after the item.
- The capacity is drawn like spell slots: the Ring of Spell Storing shows **5 pips**, one per spell level stored.
- Stored spells appear as normal spell rows: open them, check range and target, and cast them with one click.
- If the ring needs attunement and isn't attuned, the section says so and the spells stay hidden until it is.

### Store a spell
![The store window: search, caster, DC, level](docs/02-store-a-spell.jpg)

- Click **+** on the ring's section (or right-click the ring and choose **Store a spell in the ring**).
- The search window lists every allowed spell (1st to 3rd level for the ring) from **all your compendiums and the world**, with a search box, level filters and the source of each spell.
- **Only spells on the caster's sheet:** one click to list just the spells the original caster knows.
- **Original caster:** pick the character who cast the spell into the ring and their **spell save DC, attack bonus and spellcasting ability** are filled in. Choose "Other" to type them by hand.
- **Level:** store a spell at its own level or higher. A Burning Hands stored at 3rd level uses 3 of the ring's 5 levels and deals **5d6** when cast.
- **Drag and drop:** drag a spell from a compendium, the sidebar or another sheet onto the ring's section to open the window with that spell already picked.
- What doesn't fit is locked: once the ring is full, the rest of the list is greyed out.

### Cast it, and it's gone
![Casting from the sheet: the card keeps the original DC and the spell leaves the ring](docs/03-cast-and-gone.jpg)

- Cast the stored spell from the sheet like any other spell. It's cast at the level it was stored at.
- **No spell slot is spent.**
- The chat card keeps the **original caster's DC and attack bonus**, and damage, saving throw and template buttons keep working after the spell leaves the ring.
- The spell leaves the ring right away, and the pips empty.
- **Concentration:** a concentration spell leaves the list at once but stays on the sheet until concentration ends, so casting it from the ring doesn't break concentration. It's removed automatically when concentration ends.

### Discard without casting
Take a spell out of the ring without casting it, with the **X** in the store window or by right-clicking the spell and choosing **Remove from the ring without casting**.

### Works with more than one item
Recognized automatically, from any compendium (including translated names in Portuguese):

| Item | Capacity | Highest level | Spell limit |
|---|---|---|---|
| Ring of Spell Storing (SRD 2014, 2024 rules, Dungeon Master's Guide) | 5 levels | 3rd | none |
| Shield Guardian: Spell Storing (2014 and 2024 monster features) | 4 levels | 4th | 1 spell |

For homebrew, the GM can right-click **any item** and choose **Configure spell storing** to turn it on or off and set its capacity, highest spell level and spell limit. A character can carry more than one spell-storing item; each one gets its own list.

## Installation

In Foundry, go to **Add-on Modules → Install Module** and paste this manifest URL:

```
https://github.com/arcanolab/arcano-rings-and-runes/releases/latest/download/module.json
```

Then enable **Arcano Rings & Runes** in your world.

## How to use

1. Give a character a **Ring of Spell Storing** and attune to it.
2. Open the **Spells** tab: the ring has its own section.
3. Click **+**, pick the original caster, search for a spell, choose the level and click **Store**.
4. Cast the spell from the ring's section when you need it.

## Requirements

- Foundry VTT **v14**
- D&D 5e system **5.3.0** or newer
- [Arcano Lab Hub](https://github.com/arcanolab/arcano-hub): installed automatically with this module (news, updates and the Arcano Lab button)
- Optional: Dice So Nice shows the 3D dice when you roll the stored spell's damage.

## How it works

Each stored spell is a native dnd5e **Cast** activity on the item, with the original caster's DC and attack bonus set as overrides. The system creates the copy of the spell on the sheet, so DC, attack, upcasting and chat cards behave exactly like the rest of D&D 5e. No new item types, no changes to your spells.

## Settings

- **Module language:** follow Foundry, English or Português (Brasil). Set per user.
- **Only the GM manages the ring** (world setting, off by default): when on, only the GM can store spells, discard them or open the ring's spell window. Players still cast the stored spells from their sheet as usual.

## For developers

```js
const api = game.modules.get("arcano-anel").api;
api.aneis(actor);                     // spell-storing items on an actor
api.guardadas(item);                  // stored spells (Cast activities) on an item
api.abrir(item);                      // open the store window
await api.guardar(item, { uuid, nivel, cd, ataque, atributo, conjurador }); // store a spell
await api.descartar(item, activityId); // remove a stored spell without casting
api.ehAnel(item);                     // is this item a spell-storing item?
```

## Languages

English and Português (Brasil).

## Support

Bugs and suggestions: [open an issue](https://github.com/arcanolab/arcano-rings-and-runes/issues).

If you like it, follow and support Arcano Lab on [Patreon](https://www.patreon.com/arcanolab). The modules stay free for everyone.

---

### Em português

O Anel de Armazenar Magias funcionando de verdade na ficha do D&D 5e: lista própria na aba de magias, janela de busca das magias permitidas, CD e ataque do conjurador original, magia guardada acima do círculo, conjurar sem gastar espaço de magia e a magia sai do anel depois de usada. Funciona com as três versões do anel, com o Spell Storing do Guardião de Escudo e com qualquer item configurado pelo mestre. Para instalar, use o manifesto acima.
