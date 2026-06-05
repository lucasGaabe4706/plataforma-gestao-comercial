/**
 * utils/comprimirPdf.js
 * ------------------------------------------------------------------
 * Compressão de PDF via Ghostscript.
 *
 * Duas funções exportadas:
 *   comprimirPdfEmDisco(filePath)  — para PDFs já salvos em arquivo
 *   comprimirPdfBuffer(buffer)     — para PDFs em memória (Buffer)
 *
 * Ambas são silenciosamente tolerantes a falhas:
 *   - Se gs não estiver instalado → mantém original, sem exception
 *   - Se a compressão não reduzir o tamanho → mantém original
 *   - Arquivos temporários são sempre limpos no finally
 */

import { execFile } from "child_process";
import { promisify } from "util";
import fs from "fs";
import os from "os";
import path from "path";

const execFileAsync = promisify(execFile);

// /printer  = 300 dpi — boa qualidade, reduz imagens pesadas sem degradação visível
// /ebook    = 150 dpi — menor ainda, aceitável para leitura em tela
const GS_PRESET = "/printer";

function gsArgs(input, output) {
  return [
    "-sDEVICE=pdfwrite",
    "-dCompatibilityLevel=1.4",
    `-dPDFSETTINGS=${GS_PRESET}`,
    "-dNOPAUSE",
    "-dQUIET",
    "-dBATCH",
    "-dDetectDuplicateImages=true",
    `-sOutputFile=${output}`,
    input,
  ];
}

function kb(bytes) {
  return `${(bytes / 1024).toFixed(0)} KB`;
}

function pct(before, after) {
  return `${Math.round((1 - after / before) * 100)}%`;
}

/**
 * Comprime um PDF salvo em disco, substituindo o arquivo original
 * apenas se o resultado for menor. Seguro para usar em produção.
 *
 * @param {string} filePath — caminho absoluto do arquivo .pdf
 */
export async function comprimirPdfEmDisco(filePath) {
  const tempPath = filePath.replace(/\.pdf$/i, "_tmp_gs.pdf");

  try {
    const before = fs.statSync(filePath).size;

    await execFileAsync("gs", gsArgs(filePath, tempPath));

    const after = fs.statSync(tempPath).size;

    if (after < before) {
      fs.renameSync(tempPath, filePath);
      console.log(
        `[PDF] Comprimido: ${kb(before)} → ${kb(after)} (−${pct(before, after)})`
      );
    } else {
      fs.unlinkSync(tempPath);
      console.log(
        `[PDF] Ghostscript não reduziu o tamanho (${kb(before)}), mantendo original.`
      );
    }
  } catch (err) {
    console.warn(
      "[PDF] Ghostscript indisponível ou falhou, mantendo original:",
      err.message
    );
    try {
      if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
    } catch {}
  }
}

/**
 * Comprime um Buffer de PDF via arquivos temporários.
 * Retorna o buffer comprimido ou o original se a compressão falhar/não ajudar.
 *
 * @param {Buffer} buffer
 * @returns {Promise<Buffer>}
 */
export async function comprimirPdfBuffer(buffer) {
  const uid = `${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const inputPath = path.join(os.tmpdir(), `pdf_${uid}_in.pdf`);
  const outputPath = path.join(os.tmpdir(), `pdf_${uid}_out.pdf`);

  try {
    fs.writeFileSync(inputPath, buffer);
    const before = buffer.length;

    await execFileAsync("gs", gsArgs(inputPath, outputPath));

    const compressed = fs.readFileSync(outputPath);

    if (compressed.length < before) {
      console.log(
        `[PDF] Buffer comprimido: ${kb(before)} → ${kb(compressed.length)} (−${pct(before, compressed.length)})`
      );
      return compressed;
    }

    console.log(
      `[PDF] Ghostscript não reduziu o buffer (${kb(before)}), mantendo original.`
    );
    return buffer;
  } catch (err) {
    console.warn(
      "[PDF] Ghostscript indisponível ou falhou no buffer, mantendo original:",
      err.message
    );
    return buffer;
  } finally {
    for (const p of [inputPath, outputPath]) {
      try {
        if (fs.existsSync(p)) fs.unlinkSync(p);
      } catch {}
    }
  }
}
