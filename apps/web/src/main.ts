import "@text-mahjong/core";
import "./styles.css";

const app = document.querySelector<HTMLElement>("#app");

if (!app) {
  throw new Error("Missing #app root");
}

app.innerHTML = `
  <section class="shell">
    <h1>文字麻将</h1>
    <p>9:16 WebRTC MVP 初始化完成。</p>
  </section>
`;
