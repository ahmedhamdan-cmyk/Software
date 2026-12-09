export type SearchTargetType = 'all' | 'software' | 'channels';

export type ConversionActionPreference = 'auto' | 'stay_converted' | 'revert_original';

export type ConversionDetectionStatus =
  | 'converted'
  | 'likely_converted'
  | 'original'
  | 'needs_check';

export interface ConversionContext {
  isConverted: boolean;
  originalModel?: string;
  convertedModel?: string;
  preferredAction: ConversionActionPreference;
}

export interface ReceiverSpecs {
  brand?: string;
  model?: string;
  processor?: string;
  hardwareVersion?: string;
  softwareVersion?: string;
  softwareDate?: string;
  loaderOrBoard?: string;
  customerId?: string;
  conversionStatus?: ConversionDetectionStatus | string;
  conversionSuspected?: boolean;
  detectedOriginalModel?: string;
  conversionClues?: string;
  detectedText?: string;
  confidence?: 'high' | 'medium' | 'low' | string;
  suggestedQuery?: string;
}

export interface SearchSource {
  title: string;
  url: string;
  description?: string;
}

export interface FirmwareInfo {
  found: boolean;
  latestVersion: string;
  releaseDate: string;
  fileFormat: string;
  changelog: string[];
  notes: string;
  sources: SearchSource[];
}

export interface ChannelListInfo {
  found: boolean;
  title: string;
  releaseDate: string;
  satellites: string[];
  fileFormat: string;
  notes: string;
  sources: SearchSource[];
}

export type RevertMethodType =
  | 'usb_direct'
  | 'usb_renamed'
  | 'rs232_loader_dump'
  | 'flash_programmer'
  | 'unknown';

export interface ConversionAnalysis {
  status?: ConversionDetectionStatus | string;
  isConverted: boolean;
  confidence?: 'high' | 'medium' | 'low' | string;
  detectedOriginalModel: string;
  currentConvertedSoftware: string;
  riskLevel: 'high' | 'medium' | 'low' | string;
  detectionEvidence?: string;
  activeFirmwareTarget?: string;
  explanation: string;
  stayOnConversionAdvice: string;
  revertToOriginalMethod: RevertMethodType | string;
  revertToOriginalSteps: string[];
  remoteAndWifiNotes: string;
  loaderOrDumpSearchHints: string;
}

export interface StructuredSearchResult {
  receiverTitle: string;
  chipsetAndBoard: string;
  compatibilityWarning: string;
  summary: string;
  conversionAnalysis?: ConversionAnalysis;
  firmware: FirmwareInfo;
  channelList: ChannelListInfo;
  flashingSteps: string[];
}

export interface GroundingSource {
  title: string;
  url: string;
}

export interface SearchUpdatesResponse {
  success: boolean;
  structured: StructuredSearchResult | null;
  rawText: string;
  groundingSources: GroundingSource[];
  webSearchQueries: string[];
}

export interface SavedReceiverRecord {
  id: string;
  query: string;
  receiverTitle: string;
  chipsetAndBoard?: string;
  latestFirmwareVersion?: string;
  latestChannelTitle?: string;
  specs?: ReceiverSpecs;
  conversion?: ConversionContext;
  result: SearchUpdatesResponse;
  savedAt: string;
  isFavorite?: boolean;
}

export interface ProcessorDefinition {
  id: string;
  name: string;
  shortName: string;
  family: string;
  chipsetCodes: string[];
  popularBrands: string[];
  channelFormat: string;
  firmwareFormat: string;
  infoScreenShortcut: string;
  loaderTool: string;
  recoveryFileName: string;
  conversionNote: string;
}

export interface ProcessorFirmwareItem {
  title: string;
  version: string;
  releaseDate: string;
  fileFormat: string;
  compatibilityNote: string;
  sourceTitle: string;
  url: string;
}

export interface ProcessorChannelItem {
  title: string;
  releaseDate: string;
  satellites: string[];
  fileFormat: string;
  uploadMode: string;
  sourceTitle: string;
  url: string;
}

export interface ProcessorUpdatesPayload {
  summary: string;
  firmwares: ProcessorFirmwareItem[];
  channelLists: ProcessorChannelItem[];
  safetyTips: string[];
}

export interface ProcessorUpdatesResponse {
  success: boolean;
  processorId: string;
  fetchedAt: string;
  structured: ProcessorUpdatesPayload | null;
  rawText: string;
  groundingSources: GroundingSource[];
}

