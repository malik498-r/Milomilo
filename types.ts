export interface VectorImage {
  id: string;
  data: string; // Base64
  mimeType: string;
  prompt: string;
}

// Renamed to StockMetadata to avoid conflicts
export interface StockMetadata {
  titles: string[];
  keywords: string[];
}

export interface AgentState {
  status: 'idle' | 'generating' | 'review' | 'upscaling' | 'complete' | 'error';
  logs: string[];
  candidates: VectorImage[];
  selectedImage: VectorImage | null;
  upscaledBlob: Blob | null;
  metadata: StockMetadata | null;
  error?: string;
}