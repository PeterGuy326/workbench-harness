import "./embed.js";
import { $, api, codeblock, h } from "./ui.js";

try {
  if (localStorage.getItem("workbench.theme") === "light")
    document.documentElement.dataset.theme = "light";
} catch {
  /* Browser storage is optional. */
}
const snippet = `<workbench-card id="card"></workbench-card>
<script type="module">
  import "./embed.js";
  const card = document.querySelector("#card");
  // messages 是后端返回的完整 A2UI 消息数组
  card.messages = messages;
  card.addEventListener("workbench-action", ({ detail }) => {
    console.log(detail);
  });
</script>`;
$("#source").append(codeblock(snippet, "HTML"));
const item = $("#card");
if (document.documentElement.dataset.theme === "light") item.dataset.theme = "light";
item.addEventListener("workbench-action", ({ detail }) => {
  $("#event").replaceChildren(codeblock(JSON.stringify(detail, null, 2), "ACTION"));
});
try {
  const definition = await api("/cases/review");
  const response = await api("/preview", definition);
  item.messages = response.surface;
} catch (error) {
  $("#event").replaceChildren(h("p", "sub", error.message));
}
