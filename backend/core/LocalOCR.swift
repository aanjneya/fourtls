// Optional macOS-only transcription for evidence search. Never writes stock or receipts.
import Foundation
import Vision
import PDFKit

func recognize(_ handler: VNImageRequestHandler) throws -> String {
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = false
    request.recognitionLanguages = ["en-US", "de-DE", "zh-Hans", "ko-KR", "pl-PL"]
    try handler.perform([request])
    return (request.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
}

for name in CommandLine.arguments.dropFirst() {
    do {
        let url = URL(fileURLWithPath: name)
        if url.pathExtension.lowercased() == "pdf", let pdf = PDFDocument(url: url) {
            for i in 0..<min(20, pdf.pageCount) {
                guard let page = pdf.page(at:i) else { continue }
                let image = page.thumbnail(of: NSSize(width: 1700, height: 2300), for: .mediaBox)
                guard let data = image.tiffRepresentation else { continue }
                print(try recognize(VNImageRequestHandler(data: data)))
            }
        } else {
            print(try recognize(VNImageRequestHandler(url: url)))
        }
    } catch { exit(1) }
}
