// Pixel Office: space마다 도트 사무실 방 하나, 에이전트마다 책상 하나.
// 상태(작업 중·입력 대기·완료·대기)를 캐릭터 자세와 말풍선으로 보여 주고, 클릭하면 그 창으로 간다.

import { View, div, image } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { agents, spaces, run, theme } from "herdr";
import ART from "./art.js";

const DIR = "mods/pixel-office/art";
const THEMES = ["office", "christmas", "night", "library", "hanok"];
const THEME_KO = { office: "오피스", christmas: "크리스마스", night: "야간 시티", library: "도서관 서재", hanok: "한옥 서재" };
const STATUS_KO = { working: "작업 중", blocked: "입력 대기", done: "완료", idle: "대기" };
const PRIORITY = { blocked: 0, working: 1, done: 2, idle: 3 };
const KINDS = ["claude", "codex", "gemini", "grok"];
// 자세 바꾸기: 두 번째 프레임을 위에 겹쳐 투명도를 오가게 한다(타이머 없이 앱이 직접 애니메이션)
const MOTION = { working: 600, blocked: 1100, done: 1600, idle: 3200 };

// 에이전트 종류: 앱의 프로그램 표 key, 없으면 보고한 앱 이름으로
function kindOf(a) {
  const key = `${a.program?.key ?? ""} ${a.app ?? ""}`.toLowerCase();
  return KINDS.find((k) => key.includes(k)) ?? null;
}

// 방마다 4자리. 넘치면 급한 상태부터 앉히되, 자리 순서는 창 순서를 유지
function seatsFor(list) {
  let shown = list;
  if (list.length > 4) {
    const keep = new Set([...list].sort((a, b) => PRIORITY[a.status] - PRIORITY[b.status]).slice(0, 4));
    shown = list.filter((a) => keep.has(a));
  }
  return { seats: shown, hidden: list.length - shown.length };
}

export default class PixelOffice extends View {
  init(_props, _cx) {
    this.width = 0;
    this.themes = {};
    try { this.themes = JSON.parse(localStorage.getItem("themes") ?? "{}"); } catch { this.themes = {}; }
  }

  themeFor(space) {
    const saved = this.themes[space.name];
    if (THEMES.includes(saved)) return saved;
    return THEMES[(space.index - 1) % THEMES.length]; // 저장된 값이 없으면 방마다 다른 테마
  }

  cycleTheme(space, cx) {
    const next = THEMES[(THEMES.indexOf(this.themeFor(space)) + 1) % THEMES.length];
    this.themes[space.name] = next;
    try { localStorage.setItem("themes", JSON.stringify(this.themes)); } catch {}
    cx.notify();
  }

  character(a, i, layout, s) {
    const kind = kindOf(a) ?? "codex";
    const [ax, ay] = layout.chairs[i];
    const cell = ART.cell * s;
    const n = ART.frames[`${kind}_${a.status}`] ?? 1;
    const frame = (k) => image(`${DIR}/${kind}_${a.status}_${k}.png`).absolute().left(0).top(0).w(cell).h(cell);
    const label = `${a.pane_name ?? a.program?.name ?? kind} · ${STATUS_KO[a.status]}${a.title ? ` — ${a.title}` : ""}`;

    const bubble = {
      blocked: () => div().bg("#ffcf4a").text_color("#1b1b1b").child("!").loop("top", { from: -2, to: 2, period: 900 }),
      done: () => div().bg("#9be08f").text_color("#1b1b1b").child("✓"),
      working: () => div().bg("#ffffff").text_color("#1b1b1b").frames(["·", "··", "···"], 300),
    }[a.status];

    return div()
      .id(`seat-${a.pane}`)
      .absolute()
      .left((ax - ART.cell / 2) * s)
      .top((ay - ART.cell) * s)
      .w(cell)
      .h(cell)
      .cursor_pointer()
      .tooltip(label)
      .on_click(() => run("pane.focus", { pane: a.pane }))
      .child(frame(0))
      .when(n > 1, (el) => el.child(frame(1).loop("opacity", { from: 0, to: 1, period: MOTION[a.status] })))
      .when(!!bubble, (el) =>
        el.child(
          bubble()
            .absolute()
            .left(cell / 2 - 10)
            .top(-2)
            .w(22)
            .h(20)
            .rounded(4)
            .border_1()
            .border_color("#1b1b1b")
            .items_center()
            .justify_center()
            .flex()
            .text_size(13)
            .font_semibold(),
        ),
      );
  }

  room(space, list, cx) {
    const t = theme();
    const name = this.themeFor(space);
    const layout = ART.themes[name];
    const w = Math.max(240, this.width - 20);
    const s = w / 480;
    const { seats, hidden } = seatsFor(list);
    const waiting = list.some((a) => a.status === "blocked");

    return v_flex()
      .id(`room-${space.id}`)
      .rounded(8)
      .border_1()
      .border_color(waiting ? "#ffcf4a" : space.active ? t.accent ?? t.foreground : t.chrome ?? t.dim)
      .when(waiting, (el) => el.loop("opacity", { from: 0.82, to: 1, period: 1400 }))
      .overflow_hidden()
      .child(
        h_flex()
          .px(10)
          .py(6)
          .gap(8)
          .items_center()
          .justify_between()
          .bg(t.raised ?? t.surface)
          .child(
            h_flex()
              .id(`go-${space.id}`)
              .gap(6)
              .items_center()
              .cursor_pointer()
              .on_click(() => run("space.select", { id: space.id }))
              .child(div().text_size(11).text_color(t.dim ?? t.muted).child(`${space.index}`))
              .child(div().text_size(13).font_semibold().text_color(t.foreground).truncate().child(space.name)),
          )
          .child(
            div()
              .id(`theme-${space.id}`)
              .text_size(11)
              .px(6)
              .py(2)
              .rounded(4)
              .cursor_pointer()
              .text_color(t.muted)
              .hover((st) => st.bg(t.surface))
              .tooltip("테마 바꾸기")
              .on_click((_e, cx) => this.cycleTheme(space, cx))
              .child(`${THEME_KO[name]} ▸`),
          ),
      )
      .child(
        div()
          .relative()
          .w(w)
          .h(layout.height * s)
          .child(image(`${DIR}/${name}.png`).absolute().left(0).top(0).w(w).h(layout.height * s))
          .children(seats.map((a, i) => this.character(a, i, layout, s)))
          .when(hidden > 0, (el) =>
            el.child(
              div().absolute().right(6).top(6).px(6).py(2).rounded(4).bg("#000000aa")
                .text_color("#ffffff").text_size(11).child(`+${hidden}`),
            ),
          ),
      );
  }

  render(cx) {
    const t = theme();
    const all = agents();
    const bySpace = new Map();
    for (const a of all) {
      if (!bySpace.has(a.space)) bySpace.set(a.space, []);
      bySpace.get(a.space).push(a);
    }
    const list = spaces();
    const waiting = all.filter((a) => a.status === "blocked").length;

    return v_flex()
      .id("root")
      .size_full()
      .bg(t.surface)
      .on_size_change((size, cx) => {
        if (Math.abs(size.width - this.width) > 1) {
          this.width = size.width;
          cx.notify();
        }
      })
      .child(
        h_flex()
          .px(12)
          .py(8)
          .justify_between()
          .items_center()
          .child(div().text_size(13).font_semibold().text_color(t.foreground).child("Pixel Office"))
          .child(
            div()
              .text_size(11)
              .text_color(waiting ? "#ffcf4a" : t.muted)
              .child(waiting ? `입력 대기 ${waiting}` : `에이전트 ${all.length}`),
          ),
      )
      .child(
        v_flex()
          .id("rooms")
          .flex_1()
          .px(10)
          .pb(10)
          .gap(10)
          .overflow_y_scrollbar()
          .when(this.width > 0, (el) =>
            el.children(list.map((space) => this.room(space, bySpace.get(space.id) ?? [], cx))),
          )
          .when(list.length === 0, (el) =>
            el.child(div().text_size(12).text_color(t.muted).child("space가 없습니다")),
          ),
      );
  }
}
