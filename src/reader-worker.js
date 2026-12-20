// One isolated worker per scan. All model files are embedded, with no CDN access.
self.onmessage = async ({data:{model, binary, image}}) => {
  try {
    const core = await TesseractCore({wasmBinary: binary})
    core.FS.writeFile('/nor.traineddata', model)
    core.FS.writeFile('/input', image)
    const api = new core.TessBaseAPI()
    if (api.Init(null, 'nor', 1) !== 0) throw Error()
    api.SetVariable('tessedit_pageseg_mode','6')
    if (api.SetImageFile(1, 0) === 1) throw Error()
    const text = api.GetUTF8Text()
    const confidence = api.MeanTextConf()
    api.End()
    self.postMessage({text, confidence})
  } catch {
    self.postMessage({error:true})
  }
}
