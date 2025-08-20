import React, { useState, useCallback } from "react";
import {
  Upload,
  FileText,
  CheckCircle,
  XCircle,
  Download,
  Loader2,
  ExternalLink,
} from "lucide-react";
import { GlobslState } from "./globalState";
import { FileObject } from "./types";
import { utils, writeFile } from "xlsx-js-style";
import { useEvent } from "./eventBus";

const allowedFileTypes = [
  "pdf",
  ".txt",
  ".tiff",
  ".jpeg",
  ".png",
  ".eml",
  ".xml",
];
// Main Component
const FileProcessorApp: React.FC = () => {
  const [files, setFiles] = useState<FileObject[]>([]);
  const [state] = useState(() => new GlobslState());
  const [isDragging, setIsDragging] = useState(false);

  ["JobSucceeded", "JobFailed", "JobRunning"].forEach((event) =>
    useEvent(event, () => setFiles([...files]))
  );

  // File upload handler
  const handleFileUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(event.target.files || []);
      uploadFiles(selectedFiles);

      // Reset input value to allow uploading same file again
      event.target.value = "";
    },
    []
  );

  function uploadFiles(selectedFiles: File[]) {
    const fileTypeRegex = new RegExp(
      "\\.(" + allowedFileTypes.map((t) => t.replace(".", "")).join("|") + ")$",
      "i"
    );
    const allowedFiles = selectedFiles.filter((f) =>
      fileTypeRegex.test(f.name)
    );
    const fileObjects: FileObject[] = allowedFiles.map((file) => ({
      id: Math.random().toString(36).substr(2, 9),
      file,
      name: file.name,
    }));

    setFiles((prev) => [...prev, ...fileObjects]);

    // Upload each file
    fileObjects.forEach((fo) => state.dataService.uploadFile$(fo));
  }

  // Remove file
  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  // Process all files

  // Download results as Excel
  const downloadResults = useCallback(
    (files: FileObject[], withFileName = false): void => {
      // STEP 1: Create a new workbook
      const workBook = utils.book_new();

      const sheetsAndColumnNamesDict: Record<string, Set<string>> = {};
      files.forEach((file) => {
        const result = file.result ?? {};
        Object.keys(result).forEach((key: string) => {
          const columns = sheetsAndColumnNamesDict[key] ?? new Set();
          sheetsAndColumnNamesDict[key] = columns;
          const currentColumns = Object.keys(result[key]?.entities ?? {});
          currentColumns.forEach((column) => columns.add(column));
        });
      });
      const sheetNames = Object.keys(sheetsAndColumnNamesDict);
      sheetNames.forEach((sheetName) => {
        const prefix = sheetName + "_";
        const nomrmalizeColumnName = (cn: string) =>
          cn.startsWith(prefix) ? cn.slice(prefix.length) : cn;
        const dataColumnNames = [...sheetsAndColumnNamesDict[sheetName]];
        const columnNames = (
          withFileName ? ["fileName", ...dataColumnNames] : dataColumnNames
        ).map(nomrmalizeColumnName);
        const headerRow = columnNames.map((name) => ({
          v: name,
          t: "s",
          s: { font: { bold: true }, fill: { fgColor: { rgb: "B0C4DE" } } },
        }));
        const dataRows = files.map((file) =>
          toRow(file, sheetName, dataColumnNames, withFileName)
        );
        // STEP 2: Create data rows and styles
        let rows = [headerRow, ...dataRows];

        // STEP 3: Create worksheet with rows; Add worksheet to workbook
        const workSheet = utils.aoa_to_sheet(rows);
        utils.book_append_sheet(workBook, workSheet, sheetName);
      });

      // STEP 4: Write Excel file to browser
      const prefix =
        !withFileName && files.length === 1
          ? files[0].name.replace(".", "_") + "-"
          : "";
      writeFile(workBook, prefix + "extraction-results.xlsx");
    },
    []
  );

  const getStatusIcon = (status: FileObject["status"]): JSX.Element => {
    switch (status ?? "ready") {
      case "ready":
        return <FileText className="w-5 h-5 text-gray-500" />;
      // case 'uploading': return <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />;
      case "processing":
        return <Loader2 className="w-5 h-5 text-yellow-500 animate-spin" />;
      case "completed":
        return <CheckCircle className="w-5 h-5 text-green-500" />;

      case "failed":
        return <XCircle className="w-5 h-5 text-red-500" />;
      default:
        return <FileText className="w-5 h-5 text-gray-500" />;
    }
  };

  const getStatusText = (file: FileObject): string => {
    switch (file.status ?? "ready") {
      case "ready":
        return " Bereit zur Verarbeitung.";
      // case 'uploading': return 'Uploading...';
      case "processing":
        return `Datei wird verarbeitet...`;
      case "verification":
        return `Datei bereit zur manuellen Kontrolle`;
      case "completed":
        return "Abgeschlossen";
      case "failed":
        return file.error || "Error";
      default:
        return "Unknown";
    }
  };
  const handleDrop = (e: {
    preventDefault: () => void;
    dataTransfer: { files: Iterable<File> | ArrayLike<File> };
  }) => {
    e.preventDefault();
    setIsDragging(false);
    const droppedFiles = Array.from(e.dataTransfer.files) as File[];
    uploadFiles(droppedFiles);
  };

  const handleDragOver = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const completedFiles = files.filter((f) => f.status === "completed");

  const processingFilesCount = files.filter(
    (f) => !f.status || f.status === "processing"
  ).length;
  const completedFilesCount = completedFiles.length;

  const areFilesCompleted = !!completedFilesCount;
  const isProcessing = !!processingFilesCount;

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          File Processor
        </h1>
        <p className="text-gray-600">
          Dateien hochladen, per API verarbeiten und die Ergebnisse als Excel
          herunterladen{" "}
        </p>
      </div>

      {/* File Upload Area */}
      <label htmlFor="file-upload" className="cursor-pointer">
        <div
          className="mb-8"
          onDrop={handleDrop}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          style={{
            backgroundColor: isDragging ? "Gainsboro " : "transparent",
          }}
        >
          <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 nrd-center hover:border-gray-400 transition-colors">
            <Upload
              className="w-12 h-12 nrd-gray-400 mx-auto mb-4"
              style={{ stroke: "darkgray" }}
            />
            <span className="text-lg font-medium text-gray-700">
              Klicken Sie zum Hochladen von Dateien
            </span>
            <input
              id="file-upload"
              type="file"
              multiple
              className="hidden"
              onChange={handleFileUpload}
              accept={allowedFileTypes.join(" ")}
            />
            <p className="text-sm text-gray-500 mt-2">
              Sie können mehrere Dateien zur Verarbeitung auswählen
            </p>
          </div>
        </div>
      </label>

      {/* File List */}
      {files.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4">
            Files ({files.length})
            {areFilesCompleted && (
              <span className="ml-2 text-sm text-green-600">
                {completedFilesCount} Dateien abgeschlossen
              </span>
            )}
          </h2>
          <div className="space-y-3">
            {files.map((file) => (
              <div
                key={file.id}
                className="flex items-center justify-between p-4 bg-gray-50 rounded-lg"
              >
                <div className="flex items-center space-x-3 flex-1">
                  {getStatusIcon(file.status)}
                  <div className="flex-1">
                    <p className="font-medium text-gray-900 truncate">
                      {file.name}
                    </p>
                    <p className="text-sm text-gray-500">
                      {getStatusText(file)}{" "}
                    </p>
                  </div>
                </div>
                <div className="flex items-center space-x-2 ml-4">
                  {file.status === "verification" && (
                    <a
                      className="px-4 py-2 text-black-100 no-underline bg-gray-500 rounded hover:bg-gray-600 flex items-center transtion"
                      href={
                        "https://verifier.buildsimple.de/isrinformationoffice/web/index.html?tenant=PTA_PROD&locale=de&myjob=" +
                        file.jobId
                      }
                      target="verifier"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>&nbsp;Kontrolle</span>
                    </a>
                  )}
                  {file.status === "completed" && (
                    <button
                      onClick={() => downloadResults([file])}
                      className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 flex items-center space-x-1 transition-colors"
                      title="Download as Excel"
                    >
                      <Download className="w-4 h-4" />
                      <span>Excel</span>
                    </button>
                  )}
                  {!file.status && file.id && (
                    <button
                      onClick={() => removeFile(file.id!)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                      disabled={isProcessing}
                    >
                      Entfernen
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results Summary */}
      {areFilesCompleted && (
        <div className="mt-8 p-4 bg-green-50 rounded-lg">
          <h3 className="font-semibold text-green-800 mb-2">
            Verarbeitung abgeschlossen!
          </h3>
          <p className="text-green-700">
            {completedFilesCount} VON {files.length} Dateien erfolgreich
            verarbeitet. Klicken Sie auf die Excel-Schaltflächen oben, um Ihre
            Ergebnisse herunterzuladen:
          </p>
          <div className="text-center">
            <button
              onClick={() =>
                downloadResults(
                  files.filter((f) => f.status === "completed"),
                  true
                )
              }
              disabled={isProcessing}
              className="px-8 py-3 bg-blue-600 text-whit mt-4 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center space-x-2 mx-auto transition-colors"
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Dateien werden verbearbeitet...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />

                  <span>Alle Ergebnisse in einer Excel-Datei</span>
                </>
              )}
            </button>
          </div>{" "}
        </div>
      )}

      {/* Error Summary */}
      {files.some((f) => f.status === "failed") && (
        <div className="mt-4 p-4 bg-red-50 rounded-lg">
          <h3 className="font-semibold text-red-800 mb-2">Processing Errors</h3>
          <div className="text-red-700 text-sm space-y-1">
            {files
              .filter((f) => f.status === "failed")
              .map((f) => (
                <div key={f.id}>
                  <span className="font-medium">{f.name}:</span> {f.error}
                </div>
              ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default FileProcessorApp;

function toRow(
  file: FileObject,
  sheetNane: string,
  columnNames: string[],
  withFileName: boolean
) {
  const nameCell = {
    v: file.file.name,
    t: "s",
    s: { fill: { fgColor: { rgb: "DCDCDC" } } },
  };
  const dataValues = file.result?.[sheetNane]?.entities ?? {};
  const dataCells = columnNames.map((x) => {
    const data = dataValues[x] ?? { value: "", confidence: -1 };
    const confidence = data.confidence ?? 1;
    const style =
      confidence < 0
        ? { fill: { fgColor: { rgb: "1D1C1A" } } }
        : confidence < 0.9
        ? { fill: { fgColor: { rgb: "FFA4A9" } } }
        : confidence < 0.97
        ? { fill: { fgColor: { rgb: "F6F3A9" } } }
        : {};

    return { v: data.value, t: "s", s: style };
  });

  return withFileName ? [nameCell, ...dataCells] : dataCells;
}
