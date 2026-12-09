export interface EnquiryEmailData {
  id: string;
  service: string;
  name: string;
  email: string;
  phone: string | null;
  message: string;
  createdAt: Date;
}

export interface EmailDeliveryResult {
  accepted: boolean;
  providerMessageId?: string;
  errorCode?: string;
  retryable?: boolean;
}

export interface EmailProvider {
  sendEnquiry(data: EnquiryEmailData): Promise<EmailDeliveryResult>;
}
