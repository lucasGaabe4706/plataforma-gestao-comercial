export const Footer = () => {
  const currentYear = new Date().getFullYear();

  return (
    <footer className="border-t border-border bg-muted">
      <div className="container mx-auto flex h-[60px] items-center justify-center px-4">
        <p className="text-center text-xs text-muted-foreground">
          © {currentYear} — LS Company.
          <br className="sm:hidden" />
          <span className="hidden sm:inline"> </span>
          Desenvolvido por{" "}
          <a
            href="https://www.linkedin.com/in/lucas-santos-288511208?utm_source=share_via&utm_content=profile&utm_medium=member_android"
            target="_blank"
            rel="noopener noreferrer"
            className="underline underline-offset-2 hover:text-foreground transition-colors"
          >
            Lucas Santos
          </a>.
        </p>
      </div>
    </footer>
  );
};
