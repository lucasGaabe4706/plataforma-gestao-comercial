import puppeteer from "puppeteer";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function gerarPDFviaURL(url, localStorageData = {}) {

  const browser = await puppeteer.launch({
    headless: true,
    // Flags que evitam o lock de arquivos de perfil temporário no Windows
    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-features=PrivacySandboxAdsAPIs,TranslateUI",
      "--disable-background-networking",
      "--disable-component-update",
      "--disable-sync",
    ],
    // Impede o Puppeteer de tentar limpar o diretório de perfil ao fechar
    handleSIGINT: false,
    handleSIGTERM: false,
    handleSIGHUP: false,
  });

  try {
    const page = await browser.newPage();

    // timeouts “anti-trava”
    if (page.setDefaultNavigationTimeout) page.setDefaultNavigationTimeout(60_000);
    if (page.setDefaultTimeout) page.setDefaultTimeout(60_000);

    // Sanitiza (não muda teu contrato)
    const safeLocalStorageData = {
      ...localStorageData,
      selectedProducts: localStorageData?.selectedProducts ?? JSON.stringify([]),
      clientData: localStorageData?.clientData ?? JSON.stringify({}),
    };

    // Injeta localStorage + força light antes do app subir
    await page.evaluateOnNewDocument((data) => {
      try {
        for (const key in data) {
          const v = data[key];
          const value = typeof v === "string" ? v : JSON.stringify(v);
          localStorage.setItem(key, value);
        }
      } catch (e) {}

      try {
        const originalSetItem = localStorage.setItem.bind(localStorage);
        localStorage.setItem = function (key, value) {
          if (key === "theme") value = "light";
          return originalSetItem(key, value);
        };

        localStorage.setItem("theme", "light");

        const html = document.documentElement;
        html.classList.remove("dark");
        html.setAttribute("data-theme", "light");
        html.style.colorScheme = "light";

        const killDark = () => {
          html.classList.remove("dark");
          html.setAttribute("data-theme", "light");
          html.style.colorScheme = "light";
        };

        const obs = new MutationObserver(() => killDark());
        obs.observe(html, { attributes: true, attributeFilter: ["class", "data-theme"] });

        document.addEventListener("DOMContentLoaded", () => killDark());
      } catch (e) {}
    }, safeLocalStorageData);

    // Carrega SPA sem depender de networkidle0 (mais estável)
    await page.goto(url, { waitUntil: "domcontentloaded" });

    // Espera o React renderizar
    await sleep(1500);

    // Se existir waitForNetworkIdle na sua versão, usa; se não, segue
    if (typeof page.waitForNetworkIdle === "function") {
      try {
        await page.waitForNetworkIdle({ idleTime: 800, timeout: 8000 });
      } catch {}
    } else {
      // fallback leve: espera um tiquinho a mais
      await sleep(800);
    }

    const pdf = await page.pdf({
      format: "A3",
      printBackground: true,
      margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" },
      preferCSSPageSize: true,
    });

    await page.close();
    await closeBrowser(browser);
    return pdf;
  } catch (err) {
    await closeBrowser(browser);
    throw err;
  }
}

async function closeBrowser(browser) {
  try {
    await browser.close();
  } catch {
    // Ignora erros de EBUSY no cleanup de perfil temporário (Windows)
  }
}
