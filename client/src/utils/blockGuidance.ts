export interface BlockGuidance {
  code?: string;
  titleAm: string;
  titleEn: string;
  reasonAm: string;
  reasonEn: string;
  responsibleOfficeAm: string;
  responsibleOfficeEn: string;
  actionAm: string;
  actionEn: string;
}

const GUIDANCE_BY_CODE: Record<string, BlockGuidance> = {
  FARMER_NOT_FOUND: {
    code: 'FARMER_NOT_FOUND',
    titleAm: 'አርሶ አደሩ አልተገኘም',
    titleEn: 'Farmer Record Not Found',
    reasonAm: 'ይህ የQR ኮድ ወይም የአርሶ አደር መለያ በሲስተሙ ውስጥ አልተመዘገበም።',
    reasonEn: 'This QR code or Farmer ID is not registered in the system.',
    responsibleOfficeAm: 'የግብርና መምሪያ / የነዳጅ ማደያ',
    responsibleOfficeEn: 'Agriculture Office / Fuel Station',
    actionAm: 'መለያውን በትክክል መቃኘቱን ያረጋግጡ፤ ካልተመዘገበ አርሶ አደሩን ወደ ግብርና መምሪያ ይምሩ።',
    actionEn: 'Verify the QR/ID was scanned correctly, or direct the farmer to the Agriculture Office for registration.',
  },
  FARMER_INACTIVE: {
    code: 'FARMER_INACTIVE',
    titleAm: 'የአርሶ አደሩ መለያ ታግዷል',
    titleEn: 'Farmer Account Inactive',
    reasonAm: 'የአርሶ አደሩ መለያ በጊዜያዊነት ታግዷል ወይም እንቅስቃሴው ቆሟል።',
    reasonEn: 'This farmer account is currently deactivated or suspended.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'አርሶ አደሩ መለያውን ለማስነሳት ወይም ምክንያቱን ለማረጋገጥ የግብርና መምሪያን ያነጋግሩ።',
    actionEn: 'Contact the Agriculture Office to review and reactivate the farmer profile.',
  },
  FARMER_NOT_ELIGIBLE: {
    code: 'FARMER_NOT_ELIGIBLE',
    titleAm: 'አርሶ አደሩ ለነዳጅ አገልግሎት ብቁ አይደለም',
    titleEn: 'Farmer Not Eligible',
    reasonAm: 'የአርሶ አደሩ የብቁነት ሁኔታ (Eligibility) በአሁኑ ጊዜ "ብቁ (ELIGIBLE)" አይደለም።',
    reasonEn: 'The farmer eligibility status is currently not ELIGIBLE.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'የግብርና መምሪያ በአርሶ አደሮች መዝገብ ውስጥ የብቁነት ሁኔታውን ማረጋገጥ እና ወደ ELIGIBLE መቀየር አለበት።',
    actionEn: 'Agriculture Office must review and update the farmer eligibility status to ELIGIBLE.',
  },
  CARD_INACTIVE: {
    code: 'CARD_INACTIVE',
    titleAm: 'ዲጂታል ካርዱ አገልግሎት ላይ አይደለም',
    titleEn: 'Farmer Card Inactive',
    reasonAm: 'ይህ የነዳጅ ዲጂታል ካርድ ተሰርዟል፣ ጠፍቷል ወይም አገልግሎቱ ቆሟል።',
    reasonEn: 'This digital fuel card is deactivated, lost, or revoked.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'አዲስ ወይም ንቁ የነዳጅ ካርድ እንዲሰጥ አርሶ አደሩን ወደ ግብርና መምሪያ ይምሩ።',
    actionEn: 'Direct the farmer to the Agriculture Office to issue or activate a valid card.',
  },
  AUTHORIZATION_REVOKED: {
    code: 'AUTHORIZATION_REVOKED',
    titleAm: 'የነዳጅ ፈቃዱ ተሰርዟል',
    titleEn: 'Authorization Revoked',
    reasonAm: 'የዚህ ወር የነዳጅ ፈቃድ በንግድ ቢሮ ተሰርዟል።',
    reasonEn: 'This monthly fuel authorization has been revoked by the Trade Office.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ የፈቃዱን መሰረዝ ምክንያት ማየትና አስፈላጊ ከሆነ አዲስ ፈቃድ መስጠት አለበት።',
    actionEn: 'Trade Office must review the revocation and reissue authorization if approved.',
  },
  AUTHORIZATION_NOT_ACTIVE: {
    code: 'AUTHORIZATION_NOT_ACTIVE',
    titleAm: 'የነዳጅ ፈቃዱ ንቁ አይደለም',
    titleEn: 'Authorization Not Active',
    reasonAm: 'የአርሶ አደሩ የነዳጅ ፈቃድ በአሁኑ ጊዜ ንቁ (ACTIVE) ሁኔታ ላይ አይደለም።',
    reasonEn: 'The fuel authorization is not in ACTIVE status.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ በፈቃዶች (Authorizations) ገጽ ላይ የፈቃዱን ሁኔታ ማስተካከል አለበት።',
    actionEn: 'Trade Office should check and activate or reissue the authorization.',
  },
  AUTHORIZATION_EXPIRED: {
    code: 'AUTHORIZATION_EXPIRED',
    titleAm: 'የነዳጅ ፈቃዱ ጊዜ አልፎበታል',
    titleEn: 'Authorization Expired',
    reasonAm: 'የዚህ ወር የነዳጅ ፈቃድ የመጠቀሚያ ጊዜ ገደብ አልቋል።',
    reasonEn: 'The fuel authorization validity period has expired.',
    responsibleOfficeAm: 'የግብርና መምሪያ እና የንግድ ቢሮ',
    responsibleOfficeEn: 'Agriculture & Trade Office',
    actionAm: 'ለአዲሱ ወር የነዳጅ ፍላጎት በግብርና መምሪያ ቀርቦ በንግድ ቢሮ መጽደቅ አለበት።',
    actionEn: 'A new monthly fuel requirement must be submitted by Agriculture and approved by Trade.',
  },
  QUOTA_EXHAUSTED: {
    code: 'QUOTA_EXHAUSTED',
    titleAm: 'የወሩ የነዳጅ ኮታ አልቋል',
    titleEn: 'Monthly Quota Exhausted',
    reasonAm: 'አርሶ አደሩ ለዚህ ወር የተፈቀደላቸውን የነዳጅ ኮታ ሙሉ በሙሉ ተጠቅመዋል (0 ሊትር ቀሪ)።',
    reasonEn: 'The farmer has already consumed 100% of their monthly fuel quota (0 L remaining).',
    responsibleOfficeAm: 'የነዳጅ ማደያ / አርሶ አደሩ',
    responsibleOfficeEn: 'Fuel Station / Farmer',
    actionAm: 'ለዚህ ወር ተጨማሪ ነዳጅ መስጠት አይቻልም፤ ለሚቀጥለው ወር ምደባ እስኪታደስ ይጠብቁ።',
    actionEn: 'No additional fuel can be dispensed this month; wait for next month’s approved allocation.',
  },
  MONTHLY_ALLOCATION_EXHAUSTED: {
    code: 'MONTHLY_ALLOCATION_EXHAUSTED',
    titleAm: 'የወሩ የነዳጅ ምደባ አልቋል',
    titleEn: 'Monthly Allocation Exhausted',
    reasonAm: 'የዚህ ወር የነዳጅ ምደባ ቀሪ መጠን 0 ሊትር ሆኗል።',
    reasonEn: 'Monthly fuel allocation has 0 L remaining.',
    responsibleOfficeAm: 'የነዳጅ ማደያ / አርሶ አደሩ',
    responsibleOfficeEn: 'Fuel Station / Farmer',
    actionAm: 'ለዚህ ወር ተጨማሪ ነዳጅ መስጠት አይቻልም፤ ለቀጣዩ ወር እስኪታደስ ይጠብቁ።',
    actionEn: 'No additional fuel can be dispensed this month; wait for next month’s renewal.',
  },
  NO_ACTIVE_AUTHORIZATION: {
    code: 'NO_ACTIVE_AUTHORIZATION',
    titleAm: 'ለዚህ ወር የጸደቀ የነዳጅ ፈቃድ የለም',
    titleEn: 'No Active Monthly Authorization',
    reasonAm: 'ለአርሶ አደሩ በዚህ ወር የተፈቀደ ንቁ የነዳጅ ፈቃድ አልተገኘም።',
    reasonEn: 'No active monthly fuel authorization was found for this farmer in the current period.',
    responsibleOfficeAm: 'የግብርና መምሪያ እና የንግድ ቢሮ',
    responsibleOfficeEn: 'Agriculture & Trade Office',
    actionAm: 'የግብርና መምሪያ የወሩን ጥያቄ ማቅረቡን እና የንግድ ቢሮ ማጽደቁን ያረጋግጡ።',
    actionEn: 'Confirm Agriculture included this farmer in the monthly request and Trade approved it.',
  },
  PENDING_AGRICULTURE_SUBMISSION: {
    code: 'PENDING_AGRICULTURE_SUBMISSION',
    titleAm: 'የወሩ የነዳጅ ጥያቄ ገና አልቀረበም',
    titleEn: 'Pending Agriculture Submission',
    reasonAm: 'የዚህ ወር የነዳጅ ፍላጎት ጥያቄ እስካሁን በግብርና መምሪያ አልተዘጋጀም / አልቀረበም።',
    reasonEn: 'The monthly fuel requirement for this period has not been submitted by the Agriculture Office yet.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'ግብርና መምሪያ የወሩን የነዳጅ ፍላጎት ለንግድ ቢሮ እስኪልክና እስኪጸድቅ ይጠብቁ።',
    actionEn: 'Agriculture Office must prepare and submit the monthly fuel requirement to Trade Office first.',
  },
  PENDING_TRADE_APPROVAL: {
    code: 'PENDING_TRADE_APPROVAL',
    titleAm: 'የንግድ ቢሮ ማጽደቅን እየጠበቀ ነው',
    titleEn: 'Awaiting Trade Office Approval',
    reasonAm: 'የዚህ ወር የነዳጅ ጥያቄ በግብርና መምሪያ ቀርቧል፤ ነገር ግን በንግድ ቢሮ ገና አልጸደቀም።',
    reasonEn: 'This month’s fuel requirement was submitted by Agriculture Office and is waiting for Trade Office approval.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ የቀረበውን ወርሃዊ የነዳጅ ጥያቄ መርምሮ እስኪያጸድቅ ይጠብቁ።',
    actionEn: 'Trade Office must review and approve the submitted monthly fuel requirement before fuel can be dispensed.',
  },
  REQUEST_RETURNED_OR_REJECTED: {
    code: 'REQUEST_RETURNED_OR_REJECTED',
    titleAm: 'የወሩ ጥያቄ ለማስተካከያ ተመልሷል',
    titleEn: 'Monthly Request Returned / Rejected',
    reasonAm: 'የዚህ ወር የነዳጅ ጥያቄ ለማስተካከያ ወደ ግብርና መምሪያ ተመልሷል ወይም ውድቅ ተደርጓል።',
    reasonEn: 'This month’s fuel requirement was returned or rejected and needs resubmission.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'ግብርና መምሪያ አስፈላጊውን ማስተካከያ አድርጎ ጥያቄውን በድጋሚ ለንግድ ቢሮ ማቅረብ አለበት።',
    actionEn: 'Agriculture Office must correct and resubmit the monthly fuel requirement for Trade approval.',
  },
  NO_MONTHLY_ALLOCATION: {
    code: 'NO_MONTHLY_ALLOCATION',
    titleAm: 'ወርሃዊ የነዳጅ ምደባ አልተገኘም',
    titleEn: 'No Monthly Allocation Found',
    reasonAm: 'ለዚህ ወር የተመዘገበ ንቁ የነዳጅ ምደባ አልተገኘም።',
    reasonEn: 'No active monthly fuel allocation record exists for this period.',
    responsibleOfficeAm: 'የግብርና መምሪያ እና የንግድ ቢሮ',
    responsibleOfficeEn: 'Agriculture & Trade Office',
    actionAm: 'የወሩ የነዳጅ ፍላጎት በግብርና መምሪያ ተዘጋጅቶ በንግድ ቢሮ መጽደቅ አለበት።',
    actionEn: 'Agriculture must submit the monthly requirement and Trade must approve it.',
  },
  ALLOCATION_INACTIVE: {
    code: 'ALLOCATION_INACTIVE',
    titleAm: 'ወርሃዊ የነዳጅ ምደባው ንቁ አይደለም',
    titleEn: 'Monthly Allocation Inactive',
    reasonAm: 'የዚህ ወር የነዳጅ ምደባ በአሁኑ ጊዜ ንቁ ሁኔታ ላይ አይደለም።',
    reasonEn: 'The monthly fuel allocation is currently inactive.',
    responsibleOfficeAm: 'የንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ የወሩን ምደባ ሁኔታ መመርመር አለበት።',
    actionEn: 'Trade Office should review the monthly allocation status.',
  },
  MONTHLY_ALLOCATION_INACTIVE: {
    code: 'MONTHLY_ALLOCATION_INACTIVE',
    titleAm: 'ወርሃዊ የነዳጅ ምደባው ንቁ አይደለም',
    titleEn: 'Monthly Allocation Inactive',
    reasonAm: 'የዚህ ወር የነዳጅ ምደባ በአሁኑ ጊዜ ንቁ ሁኔታ ላይ አይደለም።',
    reasonEn: 'The monthly fuel allocation is currently inactive.',
    responsibleOfficeAm: 'የንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ የወሩን ምደባ ሁኔታ መመርመር አለበት።',
    actionEn: 'Trade Office should review the monthly allocation status.',
  },
  FUEL_TYPE_MISMATCH: {
    code: 'FUEL_TYPE_MISMATCH',
    titleAm: 'የነዳጅ አይነት አይዛመድም',
    titleEn: 'Fuel Type Mismatch',
    reasonAm: 'የተጠየቀው የነዳጅ አይነት ለአርሶ አደሩ ከተፈቀደው (ናፍጣ ወይም ቤንዚል) ጋር አይዛመድም።',
    reasonEn: 'Requested fuel type does not match the farmer’s approved fuel authorization.',
    responsibleOfficeAm: 'የነዳጅ ማደያ / የግብርና መምሪያ',
    responsibleOfficeEn: 'Fuel Station / Agriculture Office',
    actionAm: 'ለአርሶ አደሩ የተፈቀደውን ትክክለኛ የነዳጅ አይነት ብቻ ይምረጡ ወይም በግብርና መምሪያ መረጃውን ያስተካክሉ።',
    actionEn: 'Select the farmer’s approved fuel type, or update their pump profile at the Agriculture Office.',
  },
  SUBCITY_NOT_ASSIGNED: {
    code: 'SUBCITY_NOT_ASSIGNED',
    titleAm: 'የአርሶ አደሩ ክፍለ ከተማ አልተመዘገበም',
    titleEn: 'Sub-City Not Assigned',
    reasonAm: 'በአርሶ አደሩ መረጃ ላይ ክፍለ ከተማ (Sub-City) አልተመዘገበም።',
    reasonEn: 'Farmer profile is not assigned to a registered Sub-City.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ግብርና መምሪያ',
    responsibleOfficeEn: 'Agriculture Office',
    actionAm: 'የግብርና መምሪያ የአርሶ አደሩን መረጃ (Edit) ከፍቶ ትክክለኛውን ክፍለ ከተማና ቀበሌ መሙላት አለበት።',
    actionEn: 'Agriculture Office must edit the farmer record and assign a valid Sub-City and Kebele.',
  },
  STATION_NOT_ALLOCATED_TO_SUBCITY: {
    code: 'STATION_NOT_ALLOCATED_TO_SUBCITY',
    titleAm: 'ማደያው ለዚህ ክፍለ ከተማ አልተመደበም',
    titleEn: 'Station Not Allocated to Sub-City',
    reasonAm: 'ይህ ነዳጅ ማደያ የአርሶ አደሩን ክፍለ ከተማ እንዲያገለግል በንግድ ቢሮ አልተመደበም።',
    reasonEn: 'This fuel station is not authorized by the Trade Office to serve this farmer’s Sub-City.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'አርሶ አደሩ ለክፍለ ከተማቸው ወደተመደበው ማደያ እንዲሄዱ ያሳውቁ፤ ወይም ንግድ ቢሮ ማደያውን ለዚያ ክፍለ ከተማ መመደብ አለበት።',
    actionEn: 'Direct the farmer to a station assigned to their Sub-City, or Trade Office must assign this station to that Sub-City.',
  },
  STATION_NOT_ALLOCATED: {
    code: 'STATION_NOT_ALLOCATED',
    titleAm: 'ማደያው ለዚህ ክፍለ ከተማ አልተመደበም',
    titleEn: 'Station Not Allocated to Sub-City',
    reasonAm: 'ይህ ነዳጅ ማደያ የአርሶ አደሩን ክፍለ ከተማ እንዲያገለግል በንግድ ቢሮ አልተመደበም።',
    reasonEn: 'This fuel station is not authorized by the Trade Office to serve this farmer’s Sub-City.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'አርሶ አደሩ ለክፍለ ከተማቸው ወደተመደበው ማደያ እንዲሄዱ ያሳውቁ፤ ወይም ንግድ ቢሮ ማደያውን ለዚያ ክፍለ ከተማ መመደብ አለበት።',
    actionEn: 'Direct the farmer to a station assigned to their Sub-City, or Trade Office must assign this station to that Sub-City.',
  },
  QUOTA_EXCEEDED: {
    code: 'QUOTA_EXCEEDED',
    titleAm: 'የተጠየቀው መጠን ከቀሪው ኮታ በላይ ነው',
    titleEn: 'Requested Quantity Exceeds Balance',
    reasonAm: 'ያስገቡት የነዳጅ መጠን አርሶ አደሩ ካላቸው ቀሪ የወር ኮታ በላይ ነው።',
    reasonEn: 'Requested liters exceed the remaining authorized balance.',
    responsibleOfficeAm: 'የነዳጅ ማደያ ተወካይ',
    responsibleOfficeEn: 'Fuel Station Attendant',
    actionAm: 'ከአርሶ አደሩ ቀሪ ኮታ ጋር እኩል ወይም ያነሰ የሊትር መጠን ብቻ ያስገቡ።',
    actionEn: 'Enter a quantity less than or equal to the farmer’s remaining balance.',
  },
  MONTHLY_ALLOCATION_EXCEEDED: {
    code: 'MONTHLY_ALLOCATION_EXCEEDED',
    titleAm: 'የተጠየቀው መጠን ከቀሪው ምደባ በላይ ነው',
    titleEn: 'Exceeds Monthly Allocation',
    reasonAm: 'ያስገቡት የነዳጅ መጠን ከቀሪው የወር ምደባ በላይ ነው።',
    reasonEn: 'Requested liters exceed the remaining monthly allocation quota.',
    responsibleOfficeAm: 'የነዳጅ ማደያ ተወካይ',
    responsibleOfficeEn: 'Fuel Station Attendant',
    actionAm: 'ከቀሪው የወር ምደባ ጋር እኩል ወይም ያነሰ የሊትር መጠን ብቻ ያስገቡ።',
    actionEn: 'Enter a quantity within the remaining monthly allocation balance.',
  },
  REPRESENTATIVE_NOT_ASSIGNED: {
    code: 'REPRESENTATIVE_NOT_ASSIGNED',
    titleAm: 'ተወካዩ ከማደያ ጋር አልተገናኘም',
    titleEn: 'Representative Not Linked to Station',
    reasonAm: 'የእርስዎ መለያ ከማንኛውም ንቁ የነዳጅ ማደያ ጋር አልተገናኘም።',
    reasonEn: 'Your account is not linked to an active fuel station.',
    responsibleOfficeAm: 'የንግድ ቢሮ / የሲስተም አስተዳዳሪ',
    responsibleOfficeEn: 'Trade Office / System Admin',
    actionAm: 'መለያዎን ከነዳጅ ማደያው ጋር እንዲያገናኙ የንግድ ቢሮን ወይም የሲስተም አስተዳዳሪን ያነጋግሩ።',
    actionEn: 'Contact Trade Office or System Admin to link your account to your fuel station.',
  },
  REPRESENTATIVE_INACTIVE: {
    code: 'REPRESENTATIVE_INACTIVE',
    titleAm: 'የማደያ ተወካዩ መለያ ታግዷል',
    titleEn: 'Representative Account Deactivated',
    reasonAm: 'የማደያው ተወካይ መለያ በአሁኑ ጊዜ ንቁ አይደለም።',
    reasonEn: 'This station representative account is deactivated.',
    responsibleOfficeAm: 'የንግድ ቢሮ / የሲስተም አስተዳዳሪ',
    responsibleOfficeEn: 'Trade Office / System Admin',
    actionAm: 'መለያውን ለማንቃት የንግድ ቢሮን ወይም የሲስተም አስተዳዳሪን ያነጋግሩ።',
    actionEn: 'Contact Trade Office or System Admin to reactivate the representative account.',
  },
  REPRESENTATIVE_UNAUTHORIZED: {
    code: 'REPRESENTATIVE_UNAUTHORIZED',
    titleAm: 'የተወካይ ፈቃድ አልተሰጠም',
    titleEn: 'Representative Unauthorized',
    reasonAm: 'ተወካዩ ለዚህ ነዳጅ ማደያ የማገልገል ፈቃድ የለውም።',
    reasonEn: 'Representative is not authorized for this fuel station.',
    responsibleOfficeAm: 'የንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'ንግድ ቢሮ የማደያ ተወካዩን ምደባ ማረጋገጥ አለበት።',
    actionEn: 'Trade Office must verify and authorize the station representative.',
  },
  STATION_INACTIVE: {
    code: 'STATION_INACTIVE',
    titleAm: 'ነዳጅ ማደያው አገልግሎት ላይ አይደለም',
    titleEn: 'Fuel Station Inactive',
    reasonAm: 'ይህ የነዳጅ ማደያ በአሁኑ ጊዜ ታግዷል ወይም እንቅስቃሴው ቆሟል።',
    reasonEn: 'This fuel station is currently inactive or deactivated.',
    responsibleOfficeAm: 'የባህር ዳር ከተማ አስተዳደር ንግድ ቢሮ',
    responsibleOfficeEn: 'Trade Office',
    actionAm: 'የማደያውን ሁኔታ ለማስነሳት የንግድ ቢሮን ያነጋግሩ።',
    actionEn: 'Contact the Trade Office to reactivate the fuel station.',
  },
};

export function resolveBlockGuidance(code?: string | null, fallbackReason?: string | null): BlockGuidance {
  if (code && GUIDANCE_BY_CODE[code]) {
    return GUIDANCE_BY_CODE[code];
  }

  const text = (fallbackReason || '').toLowerCase();
  if (text.includes('not currently authorized') || text.includes('not allocated') || text.includes('sub-city')) {
    if (text.includes('profile is not assigned to a registered sub-city')) {
      return GUIDANCE_BY_CODE.SUBCITY_NOT_ASSIGNED;
    }
    return GUIDANCE_BY_CODE.STATION_NOT_ALLOCATED_TO_SUBCITY;
  }
  if (text.includes('revoked')) return GUIDANCE_BY_CODE.AUTHORIZATION_REVOKED;
  if (text.includes('expired')) return GUIDANCE_BY_CODE.AUTHORIZATION_EXPIRED;
  if (text.includes('exhausted') || text.includes('0 liters remaining') || text.includes('0 l remaining')) {
    return GUIDANCE_BY_CODE.QUOTA_EXHAUSTED;
  }
  if (text.includes('exceeds remaining')) return GUIDANCE_BY_CODE.QUOTA_EXCEEDED;
  if (text.includes('not eligible')) return GUIDANCE_BY_CODE.FARMER_NOT_ELIGIBLE;
  if (text.includes('farmer account is inactive')) return GUIDANCE_BY_CODE.FARMER_INACTIVE;
  if (text.includes('card is not active')) return GUIDANCE_BY_CODE.CARD_INACTIVE;
  if (text.includes('not found') || text.includes('unrecognized')) return GUIDANCE_BY_CODE.FARMER_NOT_FOUND;
  if (text.includes('no active monthly fuel authorization')) return GUIDANCE_BY_CODE.NO_ACTIVE_AUTHORIZATION;
  if (text.includes('no active monthly fuel allocation')) return GUIDANCE_BY_CODE.NO_MONTHLY_ALLOCATION;
  if (text.includes('fuel type')) return GUIDANCE_BY_CODE.FUEL_TYPE_MISMATCH;

  return {
    titleAm: 'አገልግሎቱ ታግዷል',
    titleEn: 'Action Blocked',
    reasonAm: fallbackReason || 'የተጠየቀው አገልግሎት በሲስተሙ ህግ መሰረት ሊቀጥል አልቻለም።',
    reasonEn: fallbackReason || 'This action cannot proceed under current system compliance rules.',
    responsibleOfficeAm: 'የግብርና መምሪያ ወይም የንግድ ቢሮ',
    responsibleOfficeEn: 'Agriculture Office or Trade Office',
    actionAm: 'ጉዳዩን እንዲመረምሩ አርሶ አደሩን ለሚመለከተው አካል (ግብርና መምሪያ ወይም ንግድ ቢሮ) ያሳውቁ።',
    actionEn: 'Please notify the responsible office (Agriculture Office or Trade Office) to resolve this block.',
  };
}

export function translateBuilderBlockReasonAm(reason: string, language: 'en' | 'am' = 'am'): string {
  if (language === 'en') return reason;

  const r = reason.toLowerCase();
  if (r.includes('uses both fuels')) {
    return 'ይህ አርሶ አደር ሁለቱንም ነዳጅ (ናፍጣ እና ቤንዚል) ይጠቀማሉ፤ ነገር ግን የሁለቱም መጠን በሙሉ አልተመዘገበም።';
  }
  if (r.includes('no monthly fuel amount')) {
    return 'በዚህ አርሶ አደር መረጃ ላይ ወርሃዊ የነዳጅ መጠን (ሊትር) አልተመዘገበም።';
  }
  if (r.includes('not both configured')) {
    return 'የናፍጣ እና የቤንዚል ነዳጅ አይነቶች በሲስተሙ ውስጥ በሙሉ አልተዋቀሩም።';
  }
  if (r.includes('no matching fuel type')) {
    return 'ለአርሶ አደሩ የተመረጠው የነዳጅ አይነት በሲስተሙ ውስጥ አልተገኘም።';
  }
  return reason;
}
