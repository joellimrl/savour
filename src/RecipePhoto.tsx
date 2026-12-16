import { useRef, useState } from "react";
import { Camera } from "lucide-react";

// Re-encode pixels locally. Neither GPS metadata nor temporary CDN URLs are saved.
async function compress(input: string | File) {
  if (
    typeof input === "string"
      ? !/^data:image\/(?:jpeg|png|webp);base64,/i.test(input) ||
        input.length > 4300000
      : !(input.type
          ? /^image\/(?:jpeg|png|webp|heic|heif|avif)$/i.test(input.type)
          : /\.(?:jpe?g|png|webp|heic|heif|avif)$/i.test(input.name)) ||
        input.size > 20 * 1024 * 1024
  )
    throw Error();
  const image = new Image();
  const url = typeof input === "string" ? input : URL.createObjectURL(input);
  try {
    image.src = url;
    await image.decode();
    const width = image.naturalWidth,
      height = image.naturalHeight;
    if (!width || !height || width * height > 60000000) throw Error();
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    for (const limit of [640, 480, 360, 240, 160]) {
      const ratio = Math.min(1, limit / Math.max(width, height));
      canvas.width = Math.max(1, Math.round(width * ratio));
      canvas.height = Math.max(1, Math.round(height * ratio));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL("image/jpeg", 0.74);
      if (
        data.length <= 32000 &&
        data.startsWith("data:image/jpeg;base64,/9j/")
      )
        return data;
    }
    throw Error();
  } finally {
    if (typeof input !== "string") URL.revokeObjectURL(url);
  }
}
export function useRecipePhoto(initial?: string) {
  const [photo, setPhoto] = useState(initial);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const generation = useRef(0);
  function choose(input?: string | File, fromPost = false) {
    const ticket = ++generation.current;
    setMessage("");
    if (fromPost || !input) setPhoto(undefined);
    setBusy(!!input);
    if (input)
      void compress(input)
        .then((data) => {
          if (ticket === generation.current) setPhoto(data);
        })
        .catch(() => {
          if (ticket === generation.current)
            setMessage(
              fromPost
                ? "Post image unavailable. Choose your own photo."
                : "Choose a supported photo up to 20 MB.",
            );
        })
        .finally(() => {
          if (ticket === generation.current) setBusy(false);
        });
  }
  const control = (
    <div className="photo-editor">
      {photo && <img src={photo} alt="Recipe preview" />}
      <div>
        <label className="photo-picker">
          <Camera />
          {busy ? "Preparing photo…" : photo ? "Change photo" : "Add photo"}
          <input
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) choose(file);
              e.target.value = "";
            }}
          />
        </label>
        {photo && (
          <button type="button" onClick={() => choose()}>
            Remove photo
          </button>
        )}
        {message && <p role="status">{message}</p>}
      </div>
    </div>
  );
  return { photo, control, busy, choose };
}
