import CryptoKit
import Foundation

/// On-demand language packs downloaded from https://arcueid.date/ (ja, zh, pt, ru), kept in
/// Library/Application Support/lang-packs and excluded from iCloud/computer backups.
///
/// Matches the apphost.js / update.js protocol (info, confirm, fetchText, stage, cancel, apply),
/// scoped strictly to language asset folders (assets/<lang>/...): it never writes or overrides
/// web/app files or base English assets, which are owned by the IPA and ios-assets release.
final class LangPacks {
    static let shared = LangPacks()

    private static let origin = "https://arcueid.date"
    private static let reservedTwoLetterDirs: Set<String> = ["se", "ui"]
    private static let textMost = 4 << 20
    private static let fileMost: Int64 = 1 << 31
    private static let triesLimit = 2

    private let dir: URL
    private let lock = NSLock()
    private let work = DispatchQueue(label: "date.arcueid.tsukirebuild.langpacks", qos: .userInitiated)

    private var state: [String: Any]
    private var meta: [String: Any]?
    private var served: [String: URL] = [:]
    private var busy = false
    private var stopped = false
    private var activeTask: URLSessionTask?

    private init() {
        dir = AssetStore.supportDir.appendingPathComponent("lang-packs", isDirectory: true)
        state = LangPacks.freshState()
        load()
    }

    // MARK: - Validation

    private static func matches(_ pattern: String, _ value: String?) -> Bool {
        guard let value else { return false }
        return value.range(of: "^\(pattern)$", options: .regularExpression) != nil
    }

    private static func isSafePath(_ s: String?) -> Bool {
        matches("[A-Za-z0-9_][A-Za-z0-9_.-]*(/[A-Za-z0-9_][A-Za-z0-9_.-]*)*", s)
    }

    private static func isLangAssetPath(_ s: String?) -> Bool {
        guard let s, isSafePath(s), s.hasPrefix("assets/") else { return false }
        let rest = s.dropFirst("assets/".count)
        guard let slash = rest.firstIndex(of: "/") else { return false }
        let head = String(rest[..<slash])
        if head == "aniplex" { return true }
        return matches("[a-z]{2}", head) && !reservedTwoLetterDirs.contains(head)
    }

    private static func isID(_ s: String?) -> Bool { matches("[0-9a-f]{12}-[0-9a-f]{8}", s) }
    private static func isHash(_ s: String?) -> Bool { matches("[0-9a-f]{32}|[0-9a-f]{64}", s) }
    private static func isVersion(_ s: String?) -> Bool { matches("[0-9a-f]{12}", s) }
    private static func isMD5(_ s: String?) -> Bool { matches("[0-9a-f]{32}", s) }

    private static func remoteURL(for from: String?) throws -> URL {
        guard let from else { throw LangPackError("not a path of the site's") }
        let parts = from.split(separator: "?", maxSplits: 2, omittingEmptySubsequences: false).map(String.init)
        guard parts.count == 1 || (parts.count == 2 && matches("h=[0-9a-f]{1,64}", parts[1])),
              isSafePath(parts[0]),
              let url = URL(string: "\(origin)/\(from)") else {
            throw LangPackError("not a path of the site's: \(from)")
        }
        return url
    }

    private static func freshState() -> [String: Any] {
        ["current": NSNull(), "previous": NSNull(), "confirmed": true, "tries": 0, "rejected": [String]()]
    }

    private func folder(_ id: String) -> URL { dir.appendingPathComponent(id, isDirectory: true) }
    private func filePlace(_ id: String, _ rel: String) -> URL {
        rel.split(separator: "/").reduce(folder(id).appendingPathComponent("files", isDirectory: true)) {
            $0.appendingPathComponent(String($1))
        }
    }

    private var currentID: String? { state["current"] as? String }
    private var previousID: String? { state["previous"] as? String }

    // MARK: - Hashing & Disk Helpers

    private static func hashHex(data: Data, like: String) -> String {
        if like.count == 32 {
            return Insecure.MD5.hash(data: data).map { String(format: "%02x", $0) }.joined()
        }
        return SHA256.hash(data: data).map { String(format: "%02x", $0) }.joined()
    }

    private static func hashFile(_ url: URL, like: String) throws -> String {
        let handle = try FileHandle(forReadingFrom: url)
        defer { try? handle.close() }
        if like.count == 32 {
            var hasher = Insecure.MD5()
            while true {
                let more: Bool = try autoreleasepool {
                    guard let data = try handle.read(upToCount: 1 << 18), !data.isEmpty else { return false }
                    hasher.update(data: data)
                    return true
                }
                if !more { break }
            }
            return hasher.finalize().map { String(format: "%02x", $0) }.joined()
        } else {
            var hasher = SHA256()
            while true {
                let more: Bool = try autoreleasepool {
                    guard let data = try handle.read(upToCount: 1 << 18), !data.isEmpty else { return false }
                    hasher.update(data: data)
                    return true
                }
                if !more { break }
            }
            return hasher.finalize().map { String(format: "%02x", $0) }.joined()
        }
    }

    private static func fileSize(_ url: URL) -> Int64? {
        ((try? FileManager.default.attributesOfItem(atPath: url.path))?[.size] as? NSNumber)?.int64Value
    }

    private func writeJSON(_ obj: [String: Any], to url: URL) throws {
        let fm = FileManager.default
        try fm.createDirectory(at: url.deletingLastPathComponent(), withIntermediateDirectories: true)
        AssetStore.excludeFromBackup(dir)
        let data = try JSONSerialization.data(withJSONObject: obj, options: [.sortedKeys])
        try data.write(to: url, options: .atomic)
    }

    private func drop(_ id: String?) {
        guard let id, LangPacks.isID(id) else { return }
        try? FileManager.default.removeItem(at: folder(id))
    }

    private func saveStateLocked() throws {
        try writeJSON(state, to: dir.appendingPathComponent("state.json"))
    }

    private func readMetaLocked(_ id: String?) -> [String: Any]? {
        guard let id, LangPacks.isID(id) else { return nil }
        let metaURL = folder(id).appendingPathComponent("meta.json")
        guard let data = try? Data(contentsOf: metaURL),
              let m = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
              (m["id"] as? String) == id,
              let files = m["files"] as? [String: [Any]] else { return nil }
        for (rel, entry) in files {
            guard LangPacks.isLangAssetPath(rel),
                  entry.count >= 2,
                  let expectedSize = (entry[0] as? NSNumber)?.int64Value,
                  LangPacks.fileSize(filePlace(id, rel)) == expectedSize else { return nil }
        }
        return m
    }

    private func useLocked(_ m: [String: Any]?) {
        var map: [String: URL] = [:]
        if let m, let id = m["id"] as? String, let files = m["files"] as? [String: Any] {
            for rel in files.keys where LangPacks.isLangAssetPath(rel) {
                map[rel] = filePlace(id, rel)
            }
        }
        meta = m
        served = map
    }

    private func giveUpLocked() {
        if let cur = currentID {
            var names = (state["rejected"] as? [String] ?? []).filter { LangPacks.isID($0) && $0 != cur }
            names.append(cur)
            if names.count > 8 { names = Array(names.suffix(8)) }
            state["rejected"] = names
            drop(cur)
        }
        let before = previousID
        let validBefore = readMetaLocked(before) != nil ? before : nil
        state["current"] = validBefore ?? NSNull()
        state["previous"] = NSNull()
        state["confirmed"] = true
        state["tries"] = 0
    }

    // MARK: - Public API

    func load() {
        lock.lock()
        defer { lock.unlock() }
        let stateURL = dir.appendingPathComponent("state.json")
        guard let data = try? Data(contentsOf: stateURL),
              let loaded = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            state = LangPacks.freshState()
            useLocked(nil)
            return
        }
        state = loaded
        if !(state["rejected"] is [String]) { state["rejected"] = [String]() }
        if currentID != nil, (state["confirmed"] as? Bool) == false {
            let tries = (state["tries"] as? NSNumber)?.intValue ?? 0
            if tries >= LangPacks.triesLimit { giveUpLocked() } else { state["tries"] = tries + 1 }
        }
        if currentID != nil, readMetaLocked(currentID) == nil { giveUpLocked() }
        useLocked(currentID.flatMap { readMetaLocked($0) })
        try? saveStateLocked()
        if !served.isEmpty { tlog("langs", "loaded \(served.count) language pack files (\(currentID ?? "-"))") }
    }

    /// Thread-safe lookup for SchemeHandler: returns a downloaded language file for `rel` (e.g. "assets/ja/index.json").
    func file(for rel: String) -> URL? {
        lock.lock()
        let url = served[rel]
        lock.unlock()
        return url
    }

    func info() -> [String: Any] {
        lock.lock()
        defer { lock.unlock() }
        return [
            "current": meta ?? NSNull(),
            "rejected": state["rejected"] as? [String] ?? [String](),
        ]
    }

    func confirm() {
        lock.lock()
        defer { lock.unlock() }
        guard (state["confirmed"] as? Bool) == false else { return }
        let old = previousID
        state["confirmed"] = true
        state["tries"] = 0
        state["previous"] = NSNull()
        try? saveStateLocked()
        if let old, old != currentID { drop(old) }
    }

    func removeAll() {
        cancel()
        lock.lock()
        defer { lock.unlock() }
        try? FileManager.default.removeItem(at: dir)
        state = LangPacks.freshState()
        useLocked(nil)
    }

    func cancel() {
        lock.lock()
        stopped = true
        let task = activeTask
        lock.unlock()
        task?.cancel()
    }

    // MARK: - Network Commands (run on background queue)

    func fetchText(path: String?, hash: String?, completion: @escaping (Result<String, Error>) -> Void) {
        work.async { [self] in
            do {
                if let hash, !LangPacks.isHash(hash) { throw LangPackError("not a hash") }
                let url = try LangPacks.remoteURL(for: path)
                lock.lock(); stopped = false; lock.unlock()
                let data = try downloadData(from: url, maxBytes: Int64(LangPacks.textMost))
                if let hash, LangPacks.hashHex(data: data, like: hash) != hash {
                    throw LangPackError("\(path ?? ""): not the file the site lists")
                }
                guard let text = String(data: data, encoding: .utf8) else { throw LangPackError("not UTF-8") }
                completion(.success(text))
            } catch {
                completion(.failure(error))
            }
        }
    }

    func stage(id: String?, files: [[String: Any]]?, onProgress: @escaping (Int64, Int64) -> Void, completion: @escaping (Result<Void, Error>) -> Void) {
        work.async { [self] in
            do {
                try stageSync(id: id, files: files, onProgress: onProgress)
                completion(.success(()))
            } catch {
                completion(.failure(error))
            }
        }
    }

    func apply(id: String?, metaObject: [String: Any]?, completion: @escaping (Result<Void, Error>) -> Void) {
        work.async { [self] in
            do {
                try applySync(id: id, m: metaObject)
                completion(.success(()))
            } catch {
                completion(.failure(error))
            }
        }
    }

    private func stageSync(id: String?, files: [[String: Any]]?, onProgress: @escaping (Int64, Int64) -> Void) throws {
        lock.lock()
        if busy { lock.unlock(); throw LangPackError("a download is already running") }
        guard let id, LangPacks.isID(id), let files else { lock.unlock(); throw LangPackError("not an update") }
        if id == currentID { lock.unlock(); throw LangPackError("already in use") }
        let curMeta = meta
        let curID = currentID
        let prevID = previousID
        busy = true
        stopped = false
        lock.unlock()
        defer {
            lock.lock()
            busy = false
            activeTask = nil
            lock.unlock()
        }

        struct Item { let path: String; let from: URL; let size: Int64; let hash: String }
        var parsed: [Item] = []
        for f in files {
            guard let path = f["path"] as? String,
                  LangPacks.isLangAssetPath(path),
                  let hash = f["hash"] as? String, LangPacks.isHash(hash),
                  let size = (f["size"] as? NSNumber)?.int64Value,
                  size >= 0, size <= LangPacks.fileMost else {
                throw LangPackError("not a language file: \(f["path"] ?? "?")")
            }
            let from = try LangPacks.remoteURL(for: f["from"] as? String)
            parsed.append(Item(path: path, from: from, size: size, hash: hash))
        }

        let fm = FileManager.default
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        AssetStore.excludeFromBackup(dir)
        if let existing = try? fm.contentsOfDirectory(atPath: dir.path) {
            for name in existing where LangPacks.isID(name) && name != id && name != curID && name != prevID {
                drop(name)
            }
        }

        let heldFiles = curMeta?["files"] as? [String: [Any]]
        var wanted: [Item] = []
        var total: Int64 = 0
        for item in parsed {
            let dest = filePlace(id, item.path)
            if LangPacks.fileSize(dest) == item.size,
               (try? LangPacks.hashFile(dest, like: item.hash)) == item.hash {
                continue
            }
            try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)
            if let curID, let heldEntry = heldFiles?[item.path], heldEntry.count >= 2,
               (heldEntry[1] as? String) == item.hash {
                let src = filePlace(curID, item.path)
                let part = dest.appendingPathExtension("part")
                try? fm.removeItem(at: part)
                if (try? fm.copyItem(at: src, to: part)) != nil,
                   (try? LangPacks.hashFile(part, like: item.hash)) == item.hash {
                    try? fm.removeItem(at: dest)
                    if (try? fm.moveItem(at: part, to: dest)) != nil { continue }
                }
                try? fm.removeItem(at: part)
            }
            wanted.append(item)
            total += item.size
        }

        tlog("langs", "staging \(id): \(wanted.count) files, \(total) bytes")
        var done: Int64 = 0
        var lastTick = Date.distantPast
        onProgress(0, total)

        for item in wanted {
            lock.lock(); let isStopped = stopped; lock.unlock()
            if isStopped { throw LangPackError("stopped") }

            let dest = filePlace(id, item.path)
            let part = dest.appendingPathExtension("part")
            try? fm.removeItem(at: part)
            try fm.createDirectory(at: dest.deletingLastPathComponent(), withIntermediateDirectories: true)

            let before = done
            do {
                let digest = try downloadToFile(from: item.from, to: part, expectedSize: item.size, hashLike: item.hash) { added in
                    done += added
                    let now = Date()
                    if now.timeIntervalSince(lastTick) >= 0.1 {
                        lastTick = now
                        onProgress(done, total)
                    }
                }
                guard done - before == item.size, digest == item.hash else {
                    try? fm.removeItem(at: part)
                    throw LangPackError("\(item.path): checksum mismatch")
                }
                try? fm.removeItem(at: dest)
                try fm.moveItem(at: part, to: dest)
            } catch {
                try? fm.removeItem(at: part)
                lock.lock(); let wasStopped = stopped; lock.unlock()
                throw wasStopped ? LangPackError("stopped") : error
            }
        }
        onProgress(done, total)
        tlog("langs", "staged \(id): \(done) bytes verified")
    }

    private func applySync(id: String?, m: [String: Any]?) throws {
        lock.lock()
        defer { lock.unlock() }
        if busy { throw LangPackError("a download is running") }
        guard let id, LangPacks.isID(id), let m,
              (m["id"] as? String) == id,
              let time = (m["time"] as? NSNumber)?.int64Value,
              let version = m["version"] as? String, LangPacks.isVersion(version),
              let assets = m["assets"] as? String, LangPacks.isMD5(assets),
              let given = m["files"] as? [String: [Any]] else {
            throw LangPackError("not an update")
        }
        var keptFiles: [String: [Any]] = [:]
        for (rel, entry) in given {
            guard LangPacks.isLangAssetPath(rel),
                  entry.count >= 2,
                  let size = (entry[0] as? NSNumber)?.int64Value,
                  let hash = entry[1] as? String, LangPacks.isHash(hash) else {
                throw LangPackError("not a language file: \(rel)")
            }
            guard LangPacks.fileSize(filePlace(id, rel)) == size else {
                throw LangPackError("\(rel) has not been downloaded")
            }
            keptFiles[rel] = [size, hash]
        }
        let kept: [String: Any] = ["id": id, "time": time, "version": version, "assets": assets, "files": keptFiles]
        try writeJSON(kept, to: folder(id).appendingPathComponent("meta.json"))
        let cur = currentID
        if id != cur {
            if (state["confirmed"] as? Bool) ?? true {
                let before = previousID
                if let before, before != id { drop(before) }
                state["previous"] = cur ?? NSNull()
            } else if let cur {
                drop(cur)
            }
        }
        state["current"] = id
        state["confirmed"] = false
        state["tries"] = 1
        try saveStateLocked()
        useLocked(kept)
        tlog("langs", "applied language pack \(id) (\(keptFiles.count) files)")
    }

    // MARK: - Streaming HTTP Helper

    private func sessionConfig() -> URLSessionConfiguration {
        let c = URLSessionConfiguration.ephemeral
        c.timeoutIntervalForRequest = 30
        c.timeoutIntervalForResource = 3600
        c.requestCachePolicy = .reloadIgnoringLocalCacheData
        c.urlCache = nil
        return c
    }

    private func downloadData(from url: URL, maxBytes: Int64) throws -> Data {
        var collected = Data()
        _ = try stream(url: url, maxBytes: maxBytes, hashLike: nil) { chunk in
            collected.append(chunk)
        }
        return collected
    }

    private func downloadToFile(from url: URL, to dest: URL, expectedSize: Int64, hashLike: String,
                                onChunk: @escaping (Int64) -> Void) throws -> String {
        FileManager.default.createFile(atPath: dest.path, contents: nil)
        let handle = try FileHandle(forWritingTo: dest)
        defer { try? handle.close() }
        let digest = try stream(url: url, maxBytes: expectedSize, hashLike: hashLike) { chunk in
            try handle.write(contentsOf: chunk)
            onChunk(Int64(chunk.count))
        }
        try handle.synchronize()
        return digest ?? ""
    }

    private func stream(url: URL, maxBytes: Int64, hashLike: String?,
                        sink: @escaping (Data) throws -> Void) throws -> String? {
        let sem = DispatchSemaphore(value: 0)
        let delegate = StreamDelegate(maxBytes: maxBytes, hashLike: hashLike, sink: sink) { sem.signal() }
        let queue = OperationQueue()
        queue.maxConcurrentOperationCount = 1
        let session = URLSession(configuration: sessionConfig(), delegate: delegate, delegateQueue: queue)
        defer { session.finishTasksAndInvalidate() }

        let task = session.dataTask(with: URLRequest(url: url))
        lock.lock()
        if stopped {
            lock.unlock()
            throw LangPackError("stopped")
        }
        activeTask = task
        lock.unlock()
        task.resume()
        sem.wait()
        lock.lock()
        if activeTask === task { activeTask = nil }
        lock.unlock()

        if let err = delegate.failure { throw err }
        return delegate.digestHex
    }
}

private struct LangPackError: LocalizedError {
    let message: String
    init(_ message: String) { self.message = message }
    var errorDescription: String? { message }
}

private final class StreamDelegate: NSObject, URLSessionDataDelegate {
    private let maxBytes: Int64
    private let hashLike: String?
    private let sink: (Data) throws -> Void
    private let onDone: () -> Void
    private var received: Int64 = 0
    private var md5 = Insecure.MD5()
    private var sha256 = SHA256()
    var failure: Error?
    var digestHex: String?

    init(maxBytes: Int64, hashLike: String?, sink: @escaping (Data) throws -> Void, onDone: @escaping () -> Void) {
        self.maxBytes = maxBytes
        self.hashLike = hashLike
        self.sink = sink
        self.onDone = onDone
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)   // no redirects away from arcueid.date
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive response: URLResponse,
                    completionHandler: @escaping (URLSession.ResponseDisposition) -> Void) {
        guard let http = response as? HTTPURLResponse, http.statusCode == 200 else {
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            failure = LangPackError("HTTP \(code)")
            completionHandler(.cancel)
            return
        }
        completionHandler(.allow)
    }

    func urlSession(_ session: URLSession, dataTask: URLSessionDataTask, didReceive data: Data) {
        received += Int64(data.count)
        if received > maxBytes {
            failure = LangPackError("larger than expected")
            dataTask.cancel()
            return
        }
        do {
            if let like = hashLike {
                if like.count == 32 { md5.update(data: data) } else { sha256.update(data: data) }
            }
            try sink(data)
        } catch {
            failure = error
            dataTask.cancel()
        }
    }

    func urlSession(_ session: URLSession, task: URLSessionTask, didCompleteWithError error: Error?) {
        if failure == nil { failure = error }
        if failure == nil, let like = hashLike {
            if like.count == 32 {
                digestHex = md5.finalize().map { String(format: "%02x", $0) }.joined()
            } else {
                digestHex = sha256.finalize().map { String(format: "%02x", $0) }.joined()
            }
        }
        onDone()
    }
}
