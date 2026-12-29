/* The pages of the bed that people.js does not know yet, and who opens each one. Loaded after people.js and before shell.js. */
for (const [page, name, users] of [
  ["cleaning", "Limpeza", ["vinicius", "renata", "paulo", "cleaning"]],
  ["transfers", "Transferências", ["vinicius", "renata", "paulo", "nursing"]],
  ["history", "Histórico", ["vinicius", "renata", "paulo"]],
]) {
  people.PAGES[page] = name;
  for (const user of people.USERS.filter((u) => users.includes(u.id))) if (!user.pages.includes(page)) user.pages.push(page);
}
