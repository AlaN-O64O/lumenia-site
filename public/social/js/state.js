// Общее состояние: кто вошёл и ОТ ЛИЦА КАКОГО ПЕРСОНАЖА сейчас действует участник.
import { charById, myCharacters } from "./characters.js";

export const ctx = { me: null };            // заполняется в main.js
export const mineChars = () => (ctx.me ? myCharacters(ctx.me.uid) : []);
export const currentChar = () => charById(currentId);

const KEY = "soc_current_char";
let currentId = "";
const subs = new Set();

function persist() { try { localStorage.setItem(KEY, currentId); } catch (e) {} }

// Выбор запоминается, но каждый раз проверяется: если персонаж больше не твой, берём первого своего.
export function initCurrent(mine) {
  let saved = "";
  try { saved = localStorage.getItem(KEY) || ""; } catch (e) {}
  currentId = mine.some((c) => c.id === saved) ? saved : (mine[0] ? mine[0].id : "");
  persist();
  return currentId;
}

export const getCurrentId = () => currentId;

export function setCurrent(id) {
  if (id === currentId) return;
  currentId = id;
  persist();
  subs.forEach((fn) => fn(id));
}

export function onCurrentChange(fn) { subs.add(fn); return () => subs.delete(fn); }
