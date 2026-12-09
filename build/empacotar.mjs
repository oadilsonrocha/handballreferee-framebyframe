// Gera o "Handball Referee.app" para Mac (Apple Silicon) a partir desta pasta.
// Uso: node build/empacotar.mjs <pasta com electron-vX-darwin-arm64.zip> <pasta com ffmpeg, yt-dlp e deno do Mac> <saída>
import { packager } from "@electron/packager";
import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const [zipDir, binDir, out] = process.argv.slice(2);
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, "package.json"), "utf8"));
const EV = process.env.HR_ELECTRON_VERSION || "45.6.2";
const UTI = "com.adilsonrocha.handballreferee.analise";
const paths = await packager({
  dir: ROOT, out, overwrite: true, platform: "darwin", arch: "arm64", electronVersion: EV, electronZipDir: zipDir,
  name: "Handball Referee", executableName: "Handball Referee", appBundleId: "com.adilsonrocha.handballreferee",
  appVersion: pkg.version, buildVersion: pkg.version, appCopyright: "Dr. Adilson Rocha Ferreira", appCategoryType: "public.app-category.sports",
  icon: path.join(ROOT, "build", "icon.icns"), asar: false, prune: false,
  extraResource: [binDir],
  ignore: [/^\/(bin|test|src|build|node_modules)(\/|$)/, /^\/build\.js$/, /\.DS_Store$/],
  extendInfo: {
    LSMinimumSystemVersion: "12.0",
    CFBundleDocumentTypes: [{ CFBundleTypeName: "Análise Handball Referee", CFBundleTypeRole: "Editor", LSHandlerRank: "Owner", LSItemContentTypes: [UTI], CFBundleTypeExtensions: ["hrfbf"], CFBundleTypeIconFile: "electron.icns" }],
    UTExportedTypeDeclarations: [{ UTTypeIdentifier: UTI, UTTypeDescription: "Análise Handball Referee", UTTypeConformsTo: ["public.json", "public.data"], UTTypeIconFile: "electron.icns", UTTypeTagSpecification: { "public.filename-extension": ["hrfbf"] } }],
    NSCameraUsageDescription: "O Handball Referee não usa a câmera.",
    NSMicrophoneUsageDescription: "O Handball Referee não usa o microfone.",
  },
});
console.log(paths.join("\n"));
