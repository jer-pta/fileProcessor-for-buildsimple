import React, { useState, useCallback } from "react";
import {
  Upload,
  FileText,
  CheckCircle,
  XCircle,
  Download,
  Loader2,
} from "lucide-react";
import { GlobslState } from "./globalState";
import { FileObject } from "./frontendTypes";
import { utils, writeFile } from "xlsx-js-style";
import { useEvent } from "./eventBus";

// Main Component
const FileProcessorApp: React.FC = () => {
  const [files, setFiles] = useState<FileObject[]>([]);
  const [processing /*, setProcessing */] = useState<boolean>(false);
  const [state] = useState(() => new GlobslState());

  ["JobSucceeded", "JobFailed"].forEach((event) =>
    useEvent(event, () => setFiles([...files]))
  );

  // File upload handler
  const handleFileUpload = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(event.target.files || []);
      const fileObjects: FileObject[] = selectedFiles.map((file) => ({
        id: Math.random().toString(36).substr(2, 9),
        file,
        name: file.name,
      }));

      setFiles((prev) => [...prev, ...fileObjects]);

      // Upload each file
      fileObjects.forEach((fo) => state.dataService.uploadFile$(fo));

      // Reset input value to allow uploading same file again
      event.target.value = "";
    },
    []
  );

  // Remove file
  const removeFile = useCallback((id: string) => {
    setFiles((prev) => prev.filter((f) => f.id !== id));
  }, []);

  // Process all files

  // Download results as CSV
  const downloadResults = useCallback((files: FileObject[]): void => {
    const columnNamesSet = new Set<string>();
    files.forEach((file) => {
      Object.keys(file.result ?? {}).forEach((key: string) =>
        columnNamesSet.add(key)
      );
    });
    const columnNames = [...columnNamesSet];
    const headerRow = columnNames.map((name) => ({
      v: name,
      t: "s",
      s: { font: { bold: true }, fill: { bgColor: { rgb: "DBDBDC" } } },
    }));
    const dataRows = files.map((file) => toRow(file, columnNames));

    const wb = utils.book_new();

    // STEP 2: Create data rows and styles
    let row = [headerRow, ...dataRows];

    // STEP 3: Create worksheet with rows; Add worksheet to workbook
    const ws = utils.aoa_to_sheet([row]);
    utils.book_append_sheet(wb, ws, "extrahierte Daten");

    // STEP 4: Write Excel file to browser
    writeFile(wb, "extraction-reslts.xlsx");
  }, []);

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
        return "Ready to process";
      // case 'uploading': return 'Uploading...';
      case "processing":
        return `Processing...`;
      case "completed":
        return "Completed";
      case "failed":
        return file.error || "Error";
      default:
        return "Unknown";
    }
  };

  const completedFiles = files.filter((f) => f.status === "completed");

  const readyFilesCount = files.filter((f) => !f.status).length;
  const completedFilesCount = completedFiles.length;

  const areFilesCompleted = !completedFilesCount;

  return (
    <div className="max-w-4xl mx-auto p-6 bg-white min-h-screen">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          File Processor
        </h1>
        <p className="text-gray-600">
          Upload files, process them via API, and download results as CSV
        </p>
      </div>

      {/* File Upload Area */}
      <div className="mb-8">
        <div className="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center hover:border-gray-400 transition-colors">
          <Upload className="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <label htmlFor="file-upload" className="cursor-pointer">
            <span className="text-lg font-medium text-gray-700">
              Click to upload files
            </span>
            <input
              id="file-upload"
              type="file"
              multiple
              className="hidden"
              onChange={handleFileUpload}
              accept=".pdf,.doc,.docx,.txt,.csv,.xlsx,.xls"
            />
          </label>
          <p className="text-sm text-gray-500 mt-2">
            Select multiple files to process
          </p>
        </div>
      </div>

      {/* File List */}
      {files.length > 0 && (
        <div className="mb-8">
          <h2 className="text-xl font-semibold mb-4">
            Files ({files.length})
            {areFilesCompleted && (
              <span className="ml-2 text-sm text-green-600">
                {completedFilesCount} completed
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
                      {getStatusText(file)}
                    </p>
                    {file.status === "processing" && (
                      <div className="w-full bg-gray-200 rounded-full h-2 mt-1">
                        <div
                          className="bg-blue-600 h-2 rounded-full transition-all duration-300"
                          style={{ width: `50%` }}
                        ></div>
                        f
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex items-center space-x-2 ml-4">
                  {file.status === "completed" && (
                    <button
                      className="px-3 py-1 bg-green-600 text-white rounded hover:bg-green-700 flex items-center space-x-1 transition-colors"
                      title="Download as CSV"
                    >
                      <Download className="w-4 h-4" />
                      <span>CSV</span>
                    </button>
                  )}
                  {!file.status && file.id && (
                    <button
                      onClick={() => removeFile(file.id!)}
                      className="px-3 py-1 bg-red-600 text-white rounded hover:bg-red-700 transition-colors"
                      disabled={processing}
                    >
                      Remove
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
            Processing Complete!
          </h3>
          <p className="text-green-700">
            {completedFilesCount} of {files.length} files processed
            successfully. Click the CSV buttons above to download your results.
          </p>
          <div className="text-center">
            <button
              onClick={() => downloadResults(completedFiles)}
              disabled={processing || readyFilesCount === 0}
              className="px-8 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center space-x-2 mx-auto transition-colors"
            >
              {processing ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Upload className="w-5 h-5" />
                  <span>
                    Process {readyFilesCount} File
                    {readyFilesCount !== 1 ? "s" : ""}
                  </span>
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

function toRow(file: FileObject, columnNames: string[]) {
  const nameCell = {
    v: file.file.name,
    t: "s",
    s: { fill: { bgColor: { rgb: "DBDBDC" } } },
  };

  const dataCells = columnNames.map((x) => {
    const data = file.result?.[x] ?? { value: "", confidence: -1 };
    const confidence = data.confidence ?? 0;
    const style =
      confidence < 0
        ? { bgColor: { rgb: "1D1C1A" } }
        : confidence < 0.9
        ? { bgColor: { rgb: "FFA4A9" } }
        : confidence < 0.97
        ? { bgColor: { rgb: "F6F3A9" } }
        : {};

    return { v: data.value, t: "s", s: style };
  });

  return [nameCell, ...dataCells];
}
