import { GoogleGenAI } from "@google/genai";
import { VectorImage, StockMetadata } from "../types";

// DIRECT API KEY INTEGRATION
const API_KEY = "AIzaSyBc-iCQUKPmpgw1GiWpVV8X0s0lsj_j3vg";
const ai = new GoogleGenAI({ apiKey: API_KEY });

// --- CONVERT TO JPG (ADOBE STOCK COMPLIANT) ---
export const convertToJPG = async (blob: Blob): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const TARGET_DIM = 5000;
      let width = img.width;
      let height = img.height;
      
      const scale = TARGET_DIM / Math.max(width, height);
      if (scale > 1) {
          width = Math.floor(width * scale);
          height = Math.floor(height * scale);
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error("Canvas context failed"));
        return;
      }
      
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, width, height);
      
      canvas.toBlob((jpgBlob) => {
        if (jpgBlob) resolve(jpgBlob);
        else reject(new Error("JPG conversion failed"));
        URL.revokeObjectURL(url);
      }, 'image/jpeg', 1.0);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Failed to load image for JPG conversion"));
    };
    img.src = url;
  });
};

// --- REAL EPS GENERATOR (OPTIMIZED) ---
export const generateRealEPS = async (blob: Blob): Promise<Blob> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const width = img.width;
      const height = img.height;
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error("Canvas context failed"));
        return;
      }
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, width, height).data;

      let eps = `%!PS-Adobe-3.0 EPSF-3.0\n`;
      eps += `%%BoundingBox: 0 0 ${width} ${height}\n`;
      eps += `%%Title: SpectraGAN Vector\n`;
      eps += `%%Creator: SpectraGAN AI Agent\n`;
      eps += `%%Pages: 1\n`;
      eps += `%%EndComments\n`;
      eps += `%%Page: 1 1\n`;
      eps += `/DeviceRGB setcolorspace\n`;
      eps += `${width} ${height} scale\n`;
      eps += `${width} ${height} 8 [${width} 0 0 -${height} 0 ${height}]\n`;
      eps += `{currentfile 3 ${width} mul string readhexstring pop} false 3 colorimage\n`;

      const hexTable = Array.from({ length: 256 }, (_, i) => i.toString(16).padStart(2, '0'));
      const hexChunks: string[] = [];
      let currentChunk = "";
      
      for (let i = 0; i < data.length; i += 4) {
        currentChunk += hexTable[data[i]] + hexTable[data[i+1]] + hexTable[data[i+2]];
        if (currentChunk.length > 8000) { 
           hexChunks.push(currentChunk);
           currentChunk = "";
        }
      }
      if (currentChunk.length > 0) hexChunks.push(currentChunk);
      
      eps += hexChunks.join("\n") + "\n";
      eps += `%%EOF`;

      const epsBlob = new Blob([eps], { type: 'application/postscript' });
      URL.revokeObjectURL(url);
      resolve(epsBlob);
    };
    img.onerror = () => reject(new Error("Failed to load image for EPS conversion"));
    img.src = url;
  });
};

export const generateVectorCandidates = async (userPrompt: string, referenceImage?: string): Promise<VectorImage[]> => {
  const isImageToVector = !!referenceImage;
  let promptToUse = userPrompt;

  if (!userPrompt.trim() && !isImageToVector) {
     promptToUse = "Geometric minimalist wolf logo, vector style, white background";
  }

  try {
      let fullPrompt = "";
      if (isImageToVector) {
          fullPrompt = `
            TASK: REDRAW THIS IMAGE AS A CLEAN VECTOR.
            Subject: ${promptToUse || "The object in the image"}.
            STRICT VISUAL RULES:
            - CONVERT to high-end Vector Graphics (SVG style).
            - NO photorealism. NO blurred edges. NO jpg artifacts.
            - CLEAN LINES.
            - BACKGROUND: Pure White (#FFFFFF).
          `;
      } else {
          fullPrompt = `
            GENERATE A BEST-SELLING ADOBE STOCK VECTOR ILLUSTRATION.
            SUBJECT: ${promptToUse}
            STYLE: Flat Vector, Clean Lines, White Background.
          `;
      }

      const parts: any[] = [];
      if (referenceImage) {
        const base64Data = referenceImage.includes(',') ? referenceImage.split(',')[1] : referenceImage;
        parts.push({
            inlineData: {
                mimeType: "image/png", 
                data: base64Data
            }
        });
      }
      parts.push({ text: fullPrompt });

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image', 
        contents: { parts },
      });

      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          return [{
            id: `img_${Date.now()}_0`,
            data: part.inlineData.data,
            mimeType: part.inlineData.mimeType,
            prompt: promptToUse
          }];
        }
      }
      return [];
    } catch (e) {
      console.error(`Generation failed`, e);
      return [];
    }
};

// --- METADATA GENERATION ---
export const generateImageMetadata = async (base64Data: string, mimeType: string): Promise<StockMetadata> => {
  const instruction = `
    Analyze this vector illustration.
    Return JSON with "titles" (array of strings) and "keywords" (array of strings).
  `;

  const imageUrl = `data:${mimeType};base64,${base64Data}`;

  try {
    const response = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: instruction },
              { type: 'image_url', image_url: { url: imageUrl } }
            ]
          }
        ],
        max_tokens: 1000
      })
    });

    if (!response.ok) throw new Error("Pollinations API Error");

    const data = await response.json();
    let text = data.choices?.[0]?.message?.content || "{}";
    text = text.replace(/```json/g, '').replace(/```/g, '').trim();
    
    const parsed = JSON.parse(text);

    // STRICT TYPE SANITIZATION
    // We map over the array and explicitly cast to String() to prevent 'string | undefined' errors.
    const rawTitles = Array.isArray(parsed.titles) ? parsed.titles : [];
    const safeTitles: string[] = rawTitles.map((t: any) => String(t || "Untitled Vector"));

    const rawKeywords = Array.isArray(parsed.keywords) ? parsed.keywords : [];
    const safeKeywords: string[] = rawKeywords.map((k: any) => String(k || "vector"));

    // Ensure we always return at least one item
    if (safeTitles.length === 0) safeTitles.push("Vector Illustration");
    if (safeKeywords.length === 0) safeKeywords.push("vector");

    return {
        titles: safeTitles,
        keywords: safeKeywords
    };

  } catch (e) {
    console.error("Metadata generation failed", e);
    return { 
        titles: ["Vector Illustration", "Stock Vector Asset", "Digital Art"], 
        keywords: ["vector", "illustration", "art", "design", "graphic"] 
    };
  }
};

export const upscaleImageService = async (base64Data: string, mimeType: string): Promise<Blob> => {
  const byteString = atob(base64Data);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  const blob = new Blob([ab], { type: mimeType });
  const file = new File([blob], "input.png", { type: mimeType });

  const formData = new FormData();
  formData.append("image", file);
  formData.append("mode", "x2");

  const response = await fetch("https://AKWBW-UPTHEIMAGE.hf.space/upscale", {
    method: "POST",
    body: formData
  });

  if (!response.ok) throw new Error("Upscaling service failed");
  return await response.blob();
};