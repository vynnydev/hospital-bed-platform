import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

import type { CleaningSource, CleaningTask, Sent } from "./cleaning";
import { timeOf } from "./labels";
import { QueuePage } from "./QueuePage";
import { READ_AGAIN_MS } from "./use-tasks";

const task = (room: string, state: CleaningTask["state"], more: Partial<CleaningTask> = {}): CleaningTask => ({
  id: room,
  bedId: `bed-${room}`,
  bedName: "A",
  roomName: room,
  departmentName: "Enfermaria",
  floorId: "f2",
  floorName: "2º andar",
  state,
  waitingSince: "2027-01-04T10:00:00Z",
  stepStartedAt: "2027-01-04T10:00:00Z",
  rejectionNote: null,
  ...more,
});

let tasks: CleaningTask[];
let visibility: DocumentVisibilityState;
const source = {
  listHospitals: () => Promise.resolve([{ id: "h1", name: "Hospital Modelo", floors: [{ id: "f2", name: "2º andar" }] }]),
  listTasks: vi.fn(() => Promise.resolve(tasks)),
  isBlocked: () => Promise.resolve(false),
  send: vi.fn((): Promise<Sent> => Promise.resolve({ status: "done" })),
} satisfies CleaningSource;

const button = (name: string) => screen.getByRole("button", { name });
const press = (name: string) => act(async () => void fireEvent.click(button(name)));
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-01-04T12:00:00Z") });
  visibility = "visible";
  vi.spyOn(document, "visibilityState", "get").mockImplementation(() => visibility);
  tasks = [task("211", "awaiting_cleaning"), task("212", "cleaning")];
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  source.listTasks.mockReset().mockImplementation(() => Promise.resolve(tasks));
  source.send.mockReset().mockImplementation(() => Promise.resolve({ status: "done" }));
});

async function open() {
  render(<QueuePage source={source} />);
  await pass(0);
  source.listTasks.mockClear();
}

test("reads again every 30 seconds, but never with the page hidden", async () => {
  await open();
  await pass(READ_AGAIN_MS);
  expect(source.listTasks).toHaveBeenCalledTimes(1);

  visibility = "hidden";
  await pass(READ_AGAIN_MS * 4);
  expect(source.listTasks).toHaveBeenCalledTimes(1);

  visibility = "visible";
  await act(async () => void document.dispatchEvent(new Event("visibilitychange")));
  expect(source.listTasks).toHaveBeenCalledTimes(2);
});

test("while a question is open, nothing changes by itself", async () => {
  await open();
  await press("Iniciar limpeza do leito 211-A");
  tasks = [];
  await pass(READ_AGAIN_MS * 2);

  expect(source.listTasks).not.toHaveBeenCalled();
  expect(button("Sim, iniciar")).toHaveFocus();

  await press("Ainda não");
  await pass(READ_AGAIN_MS);
  expect(screen.queryByText("Leito 211-A")).not.toBeInTheDocument();
});

test("an answer that was on its way does not change a question opened meanwhile", async () => {
  await open();
  let answer: (tasks: CleaningTask[]) => void = () => {};
  source.listTasks.mockImplementationOnce(() => new Promise((resolve) => (answer = resolve)));
  await pass(READ_AGAIN_MS);
  await press("Iniciar limpeza do leito 211-A");
  await act(async () => answer([]));

  expect(button("Sim, iniciar")).toHaveFocus();
});

test("the focus goes with the card when the bed changes of list", async () => {
  await open();
  button("Iniciar limpeza do leito 211-A").focus();
  tasks = [task("211", "cleaning"), task("212", "cleaning")];
  await pass(READ_AGAIN_MS);
  expect(button("Concluir limpeza do leito 211-A")).toHaveFocus();

  tasks = [];
  await pass(READ_AGAIN_MS);
  expect(screen.getByRole("heading", { name: "Na fila (0)" })).toHaveFocus();
});

test("a failure keeps the queue and says how old it is", async () => {
  await open();
  source.listTasks.mockImplementation(() => Promise.reject(new Error("down")));
  const readAt = timeOf(new Date());
  await pass(READ_AGAIN_MS * 3);

  expect(screen.getByRole("alert")).toHaveTextContent(`Não foi possível atualizar. Os dados são das ${readAt}.`);
  expect(screen.getByText("Leito 211-A")).toBeVisible();

  source.listTasks.mockImplementation(() => Promise.resolve(tasks));
  await press("Tentar de novo");
  expect(screen.getByRole("alert")).toBeEmptyDOMElement();
});

test("a question ends when the button finds the bed in another state", async () => {
  await open();
  await press("Iniciar limpeza do leito 211-A");
  tasks = [task("211", "cleaning")];
  await press("Atualizar");
  expect(screen.queryByRole("button", { name: "Ainda não" })).not.toBeInTheDocument();

  // And the queue goes back to reading by itself.
  source.listTasks.mockClear();
  await pass(READ_AGAIN_MS);
  expect(source.listTasks).toHaveBeenCalledTimes(1);
});

test("a saved step stays on the screen even when the queue cannot be read after it", async () => {
  await open();
  await press("Iniciar limpeza do leito 211-A");
  source.listTasks.mockImplementation(() => Promise.reject(new Error("down")));
  await press("Sim, iniciar");

  const list = screen.getByRole("region", { name: "Em limpeza (2)" });
  expect(within(list).getByRole("heading", { name: "Leito 211-A" })).toHaveFocus();
  expect(source.send).toHaveBeenCalledExactlyOnceWith("start", "211");
});
