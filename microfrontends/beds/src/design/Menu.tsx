/** Plain links: each address is a page of its own, with only its app. */
const PAGES = [
  { name: "Mapa", address: "/" },
  { name: "Limpeza", address: "/limpeza" },
];

export function Menu() {
  return (
    <nav aria-label="Páginas" className="flex rounded-full bg-band-control p-1 max-sm:order-last max-sm:w-full">
      {PAGES.map(({ name, address }) => (
        <a
          key={address}
          href={address}
          aria-current={location.pathname === address ? "page" : undefined}
          className="grid min-h-10 place-items-center rounded-full px-5 hover:bg-band-control-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-band aria-[current=page]:bg-on-band aria-[current=page]:font-medium aria-[current=page]:text-band-ink max-sm:flex-1"
        >
          {name}
        </a>
      ))}
    </nav>
  );
}
