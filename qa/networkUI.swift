import Cocoa
import WebKit
let app = NSApplication.shared
let base = URL(fileURLWithPath: FileManager.default.currentDirectoryPath)
@MainActor func run(_ width:Int) async throws {
 let config = WKWebViewConfiguration()
 config.websiteDataStore = .nonPersistent()
 let frame = NSRect(x:0,y:0,width:width,height:width<700 ? 1420:960)
 let window = NSWindow(contentRect:frame,styleMask:.borderless,backing:.buffered,defer:false)
 let web = WKWebView(frame:frame,configuration:config)
 window.contentView = web
 let url = base.appendingPathComponent("index.html")
 web.loadFileURL(url,allowingReadAccessTo:base)
 func wait() async throws {try await Task.sleep(nanoseconds:180000000)}
 func check(_ js:String) async throws {
 try await wait()
 let value = try await web.evaluateJavaScript("Boolean(document.documentElement.scrollWidth<=innerWidth && ("+js+"))")
 guard value as? Bool == true else {fatalError(js)}
 }
 func shot(_ name:String) async throws {
 let img = try await web.takeSnapshot(configuration:nil)
 let data = NSBitmapImageRep(data:img.tiffRepresentation!)!.representation(using:.png,properties:[:])!
 try data.write(to:base.appendingPathComponent("qa/\(name)\(width).png"))
 }
 try await wait()
 try await check("document.querySelectorAll('.status:not(.bad)').length===2")
 try await shot("start")
 try await check("($('prepare').click(),true)")
 try await check("document.getElementById('envelope').textContent.length>100")
 print(try await web.evaluateJavaScript("[document.getElementById('simulation').textContent,document.getElementById('envelope').textContent.length]"))
 try await check("$('recall').click() || true")
 try await check("document.querySelectorAll('.bad').length===2 && $('A').innerText.includes('Recalled')")
 let n = width<700 ? 2:1
 try await check("($('draft\(n)').click(),$('race').click(),head===\(n) && conflict)")
 try await check("(()=>{let s=document.querySelector('#A select');s.selectedIndex=1;s.onchange();return true})()")
 try await check("document.querySelector('#A .status').innerText==='Current' && document.querySelector('#B .bad')")
 try await shot("compare")
 try await check("(()=>{let s=document.querySelector('#B select');s.selectedIndex=1;s.onchange();return true})()")
 try await check("$('step').innerText.includes('agree') && document.querySelectorAll('.status:not(.bad)').length===2")
 for (i,label) in ["Mark changed","Invalid signature"].enumerated(){
 try await check("(document.querySelector('#A details').open=true,document.querySelectorAll('#A button')[\(i)].click(),true)")
 try await check("document.querySelector('#A .bad').innerText==='\(label)' && !document.querySelector('#B .bad')")
 try await check("(document.querySelector('#A button').click(),true)")
 try await check("!document.querySelector('.bad')")
 }
 try await check("($('reset').click(),head===0 && !conflict)")
 print("PASS",width)
 _ = window.contentView
}
Task { @MainActor in
 do {for w in [1280,375]{try await run(w)};exit(0)} catch {print(error);exit(1)}
}
app.run()
