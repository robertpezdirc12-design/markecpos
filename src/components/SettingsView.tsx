import { useEffect, useMemo, useState } from 'react';
import { FiscalCountry, Order, RestaurantSettings, Operator } from '../types';
import {
  FISCAL_COUNTRY_PRESETS,
  getFiscalCountry,
  hasValidSiTaxIdCheckDigit,
  validateTaxId,
} from '../lib/fiscal';
import { formatNumberSl, formatPercentSl, parseDecimalSl } from '../lib/totals';
import { dateKey } from '../lib/time';
import {
  getOperatorPermissions,
  PERMISSION_KEYS,
  PERMISSION_META,
  ROLE_DEFAULT_PERMISSIONS,
  type PermissionKey,
} from '../lib/permissions';
import {
  deleteTenantCertificateRemote,
  fetchFiscalServerStatus,
  FiscalServerStatus,
  previewBusinessPremiseXml,
  registerBusinessPremise,
  requestFiscalXmlPreview,
  sendFiscalEcho,
  TenantCertMetadata,
  testTenantCertificateRemote,
  uploadTenantCertificate,
} from '../lib/fiscalClient';
import { 
  Building2, 
  Percent, 
  Receipt, 
  Users, 
  Database, 
  Download, 
  RotateCcw, 
  Plus, 
  Pencil, 
  Trash2, 
  AlertTriangle,
  Check,
  ShieldCheck,
  CloudOff,
  Send,
  FileCode2,
  RefreshCw,
  Upload,
  KeyRound,
  Eye,
  EyeOff,
  Printer,
  FileText,
  FileUp,
} from 'lucide-react';
import { EInvoiceSettingsSection } from './office/EInvoiceSettingsSection';
import { VkrRegisterSection } from './office/VkrRegisterSection';
import { InternalActModal } from './office/InternalActModal';
import { PrinterTestModal } from './PrinterTestModal';
import { downloadFullBackupJSON, restoreFullBackupJSON } from '../lib/backup';
import { pluralDays, pluralRecords } from '../lib/plural';

interface SettingsViewProps {
  settings: RestaurantSettings;
  operators: Operator[];
  orders: Order[];
  authEmail: string | null;
  authSigningIn?: boolean;
  onSignInCloud?: () => void;
  storageBytesUsed: number;
  onSaveSettings: (settings: RestaurantSettings) => void;
  onSaveOperators: (operators: Operator[]) => void;
  onSyncFiscalQueue: (orderIds?: string[]) => Promise<{ synced: number; failed: number }>;
  onExportCSV: (
    type:
      | 'orders'
      | 'history'
      | 'payments'
      | 'shifts'
      | 'menu'
      | 'customers'
      | 'attendance'
      | 'attendance_events'
      | 'accounting'
  ) => void;
  onResetDemoData: () => void;
  onShowToast: (msg: string, type: 'success' | 'warning' | 'error' | 'info') => void;
}

export function SettingsView({
  settings,
  operators,
  orders,
  authEmail,
  authSigningIn = false,
  onSignInCloud,
  storageBytesUsed,
  onSaveSettings,
  onSaveOperators,
  onSyncFiscalQueue,
  onExportCSV,
  onResetDemoData,
  onShowToast,
}: SettingsViewProps) {
  const storageOverQuota = storageBytesUsed > 5000 * 1024;

  // Local form state for settings
  const [name, setName] = useState(settings.restaurantName || settings.name || 'Bistro Lipa');
  const [nameError, setNameError] = useState('');
  const [address, setAddress] = useState(settings.address || '');
  const [phone, setPhone] = useState(settings.phone || '');
  const [taxRatePercent, setTaxRatePercent] = useState(formatNumberSl(settings.taxRatePercent));
  const [taxRateReducedPercent, setTaxRateReducedPercent] = useState(
    formatNumberSl(settings.taxRateReducedPercent ?? 9.5)
  );
  const [serviceChargeEnabled, setServiceChargeEnabled] = useState(settings.serviceChargeEnabled);
  const [serviceChargePercent, setServiceChargePercent] = useState(
    formatNumberSl(settings.serviceChargePercent)
  );
  const [receiptHeader, setReceiptHeader] = useState(settings.receiptHeader || '');
  const [receiptFooter, setReceiptFooter] = useState(settings.receiptFooter || '');
  const [receiptTaxId, setReceiptTaxId] = useState(settings.receiptTaxId || '');
  const [fiscalCountry, setFiscalCountry] = useState<FiscalCountry>(getFiscalCountry(settings));
  const [fiscalEnv, setFiscalEnv] = useState<'sandbox' | 'test' | 'production'>(
    settings.fiscalEnv || 'sandbox'
  );
  const [fiscalOfflineMode, setFiscalOfflineMode] = useState<boolean>(
    Boolean(settings.fiscalOfflineMode)
  );
  const [internalActNumber, setInternalActNumber] = useState(
    settings.internalActNumber || 'IA-2026-01'
  );
  const [businessPremiseId, setBusinessPremiseId] = useState(
    settings.businessPremiseId || 'PROSTOR-1'
  );
  const [deviceId, setDeviceId] = useState(settings.deviceId || 'BLAG-1');
  const [premiseStreet, setPremiseStreet] = useState(settings.premiseStreet || 'Slovenska cesta');
  const [premiseHouseNumber, setPremiseHouseNumber] = useState(settings.premiseHouseNumber || '42');
  const [premisePostalCode, setPremisePostalCode] = useState(settings.premisePostalCode || '1000');
  const [premiseCity, setPremiseCity] = useState(settings.premiseCity || 'Ljubljana');
  const [premiseCadastralNumber, setPremiseCadastralNumber] = useState(
    settings.premiseCadastralNumber || ''
  );
  const [premiseBuildingNumber, setPremiseBuildingNumber] = useState(
    settings.premiseBuildingNumber || ''
  );
  const [premiseBuildingSectionNumber, setPremiseBuildingSectionNumber] = useState(
    settings.premiseBuildingSectionNumber || ''
  );
  const [premiseWorkingHours, setPremiseWorkingHours] = useState(
    settings.premiseWorkingHours || 'Pon-Ned 08:00-22:00'
  );
  const [premiseValidityDate, setPremiseValidityDate] = useState(
    () => dateKey(new Date())
  );
  const [premiseRegisteredAt, setPremiseRegisteredAt] = useState<string | null>(
    settings.premiseRegisteredAt || null
  );
  const [kdsWarnMinutes, setKdsWarnMinutes] = useState(String(settings.kdsWarnMinutes ?? 8));
  const [kdsLateMinutes, setKdsLateMinutes] = useState(String(settings.kdsLateMinutes ?? 15));
  const [kdsError, setKdsError] = useState('');
  const [registerTileStyle, setRegisterTileStyle] = useState<'photo' | 'compact'>(
    settings.registerTileStyle ?? 'photo'
  );
  const [printerPaperWidth, setPrinterPaperWidth] = useState<'80mm' | '58mm'>(
    settings.printerPaperWidth ?? '80mm'
  );
  const [autoLockMinutes, setAutoLockMinutes] = useState(
    String(settings.autoLockMinutes ?? 0)
  );
  const [vkrSerialNumber, setVkrSerialNumber] = useState(settings.vkrSerialNumber || '');
  const [workTimeBreakMode, setWorkTimeBreakMode] = useState<'manual' | 'ask_on_exit'>(
    settings.workTimeBreakMode === 'ask_on_exit' ? 'ask_on_exit' : 'manual'
  );
  const [workTimeReviewDay, setWorkTimeReviewDay] = useState(
    String(settings.workTimeReviewDay ?? 0)
  );
  const [preventClockOutWithOpenOrders, setPreventClockOutWithOpenOrders] = useState(
    Boolean(settings.preventClockOutWithOpenOrders)
  );
  const [requireClockInForSales, setRequireClockInForSales] = useState(
    Boolean(settings.requireClockInForSales)
  );
  const [maxDailyHours, setMaxDailyHours] = useState(String(settings.maxDailyHours ?? 13));
  const [minRestHours, setMinRestHours] = useState(String(settings.minRestHours ?? 11));

  // Fiscal backend & XML preview state
  const [serverStatus, setServerStatus] = useState<FiscalServerStatus | null>(null);
  const [checkingServer, setCheckingServer] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [xmlPreview, setXmlPreview] = useState<{ schema: string; xml: string } | null>(null);
  const [loadingXml, setLoadingXml] = useState(false);

  // Per-user self-service .p12 / .pfx upload state
  const [tenantCert, setTenantCert] = useState<TenantCertMetadata | null>(null);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState('');
  const [showCertPassword, setShowCertPassword] = useState(false);
  const [uploadingCert, setUploadingCert] = useState(false);
  const [testingCert, setTestingCert] = useState(false);
  const [replacingCert, setReplacingCert] = useState(false);
  const [confirmRemoveCert, setConfirmRemoveCert] = useState(false);
  const [certFeedback, setCertFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [echoLoading, setEchoLoading] = useState(false);
  const [echoResult, setEchoResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [premiseBusy, setPremiseBusy] = useState(false);
  const [premiseFeedback, setPremiseFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Operator modal state
  const [isOpModalOpen, setIsOpModalOpen] = useState(false);
  const [editingOp, setEditingOp] = useState<Operator | null>(null);
  const [opName, setOpName] = useState('');
  const [opRole, setOpRole] = useState<'manager' | 'server' | 'cashier'>('server');
  const [opTaxId, setOpTaxId] = useState('');
  const [opPin, setOpPin] = useState('');
  const [pinError, setPinError] = useState('');
  const [opEmploymentType, setOpEmploymentType] = useState<
    'full_time' | 'hours_per_day' | 'student' | 'external'
  >('full_time');
  const [opDailyHours, setOpDailyHours] = useState('4');
  const [opIrregular, setOpIrregular] = useState(true);
  const [opWorkControl, setOpWorkControl] = useState<'none' | 'warn' | 'block'>('none');
  const [opMaxAnnualOvertime, setOpMaxAnnualOvertime] = useState('170');
  const [opTrackStart, setOpTrackStart] = useState('');
  const [opNoTransport, setOpNoTransport] = useState(false);
  const [opPermissions, setOpPermissions] = useState<Record<PermissionKey, boolean>>(
    ROLE_DEFAULT_PERMISSIONS.server
  );

  // Reset confirmation & office modals state
  const [isResetConfirmOpen, setIsResetConfirmOpen] = useState(false);
  const [internalActOpen, setInternalActOpen] = useState(false);
  const [printerTestOpen, setPrinterTestOpen] = useState(false);

  const preset = FISCAL_COUNTRY_PRESETS[fiscalCountry];
  const taxIdCheck = useMemo(
    () => validateTaxId(fiscalCountry, receiptTaxId),
    [fiscalCountry, receiptTaxId]
  );
  const pendingFiscalOrders = useMemo(
    () => orders.filter((o) => o.fiscalStatus === 'pending_sync' || o.fiscalStatus === 'failed'),
    [orders]
  );

  const refreshServerStatus = async () => {
    setCheckingServer(true);
    try {
      const st = await fetchFiscalServerStatus();
      setServerStatus(st);
      setTenantCert(st.tenantCert || null);
    } finally {
      setCheckingServer(false);
    }
  };

  useEffect(() => {
    void refreshServerStatus();
  }, [authEmail]);

  useEffect(() => {
    if (!isOpModalOpen && !isResetConfirmOpen && !xmlPreview) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (xmlPreview) setXmlPreview(null);
      else if (isResetConfirmOpen) setIsResetConfirmOpen(false);
      else if (isOpModalOpen) setIsOpModalOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpModalOpen, isResetConfirmOpen, xmlPreview]);

  const handleUploadCertificate = async () => {
    if (!authEmail) {
      onShowToast('Najprej se prijavite z Google računom.', 'warning');
      return;
    }
    if (!certFile) {
      setCertFeedback({ type: 'err', text: 'Izberite datoteko .p12 ali .pfx.' });
      return;
    }
    if (!certPassword) {
      setCertFeedback({ type: 'err', text: 'Vnesite geslo digitalnega potrdila.' });
      return;
    }
    if (certFile.size > 256 * 1024) {
      setCertFeedback({ type: 'err', text: 'Datoteka je prevelika (največ 256 KB).' });
      return;
    }

    setUploadingCert(true);
    setCertFeedback(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Datoteke ni bilo mogoče prebrati.'));
        reader.readAsDataURL(certFile);
      });

      const res = await uploadTenantCertificate({
        country: fiscalCountry,
        fileName: certFile.name,
        fileBase64: base64,
        password: certPassword,
      });

      if (!res.ok || !res.metadata) {
        setCertFeedback({
          type: 'err',
          text: res.error || 'Napačno geslo ali neveljavna datoteka .p12 / .pfx.',
        });
        return;
      }

      setTenantCert(res.metadata);
      setCertFile(null);
      setCertPassword('');
      setShowCertPassword(false);
      setReplacingCert(false);
      setCertFeedback({
        type: 'ok',
        text: res.message || 'Potrdilo je preverjeno in varno šifrirano shranjeno.',
      });
      onShowToast('Digitalno potrdilo je uspešno naloženo.', 'success');
      void refreshServerStatus();
    } catch (err) {
      setCertFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Napaka pri nalaganju potrdila.',
      });
    } finally {
      setUploadingCert(false);
    }
  };

  const handleTestCertificate = async () => {
    setTestingCert(true);
    setCertFeedback(null);
    try {
      const res = await testTenantCertificateRemote();
      if (res.metadata) setTenantCert(res.metadata);
      if (res.ok) {
        setCertFeedback({ type: 'ok', text: res.message || 'Potrdilo je veljavno.' });
        onShowToast('Test digitalnega potrdila uspešen.', 'success');
      } else {
        setCertFeedback({ type: 'err', text: res.message || res.error || 'Test ni uspel.' });
        onShowToast(res.message || res.error || 'Test potrdila ni uspel.', 'error');
      }
    } finally {
      setTestingCert(false);
    }
  };

  const handleDeleteCertificate = async () => {
    const res = await deleteTenantCertificateRemote();
    setConfirmRemoveCert(false);
    if (res.ok) {
      setTenantCert(null);
      setReplacingCert(false);
      setCertFeedback(null);
      onShowToast('Digitalno potrdilo je odstranjeno s strežnika.', 'info');
      void refreshServerStatus();
    } else {
      onShowToast(res.error || 'Potrdila ni bilo mogoče odstraniti.', 'error');
    }
  };

  const handleSwitchCountry = (next: FiscalCountry) => {
    setFiscalCountry(next);
    const p = FISCAL_COUNTRY_PRESETS[next];
    setTaxRatePercent(formatNumberSl(p.taxRatePercent));
    setTaxRateReducedPercent(formatNumberSl(p.taxRateReducedPercent));
    if (next === 'HR' && businessPremiseId === 'PROSTOR-1') {
      setBusinessPremiseId('POSL1');
    } else if (next === 'SI' && businessPremiseId === 'POSL1') {
      setBusinessPremiseId('PROSTOR-1');
    }
    if (next === 'HR' && deviceId === 'BLAG-1') {
      setDeviceId('1');
    } else if (next === 'SI' && deviceId === '1') {
      setDeviceId('BLAG-1');
    }
    onShowToast(
      `Preklopljeno na ${p.label} (stopnje ${formatPercentSl(p.taxRateReducedPercent)} / ${formatPercentSl(p.taxRatePercent)}). Shranite spremembe.`,
      'info'
    );
  };

  const handleSyncQueueClick = async () => {
    setSyncingQueue(true);
    try {
      const res = await onSyncFiscalQueue();
      if (res.synced > 0) {
        onShowToast(`Poslanih računov iz čakalne vrste: ${res.synced}.`, 'success');
      } else if (res.failed > 0) {
        onShowToast(`Neuspešnih pošiljanj: ${res.failed}. Preverite povezavo s strežnikom.`, 'error');
      } else {
        onShowToast('V čakalni vrsti ni računov za pošiljanje.', 'info');
      }
    } finally {
      setSyncingQueue(false);
    }
  };

  const handleOpenXmlPreview = async () => {
    const sampleOrder =
      orders.find((o) => o.serviceStatus === 'closed' && o.zoi) ||
      orders.find((o) => o.payments.length > 0) ||
      orders[0];
    if (!sampleOrder) {
      onShowToast('Ni računa za predogled XML sporočila.', 'warning');
      return;
    }
    setLoadingXml(true);
    try {
      const preview = await requestFiscalXmlPreview(sampleOrder, {
        ...settings,
        fiscalCountry,
        receiptTaxId: receiptTaxId.trim(),
        businessPremiseId: businessPremiseId.trim() || preset.premisePlaceholder,
        deviceId: deviceId.trim() || preset.devicePlaceholder,
        taxRatePercent: parseDecimalSl(taxRatePercent) || preset.taxRatePercent,
        taxRateReducedPercent: parseDecimalSl(taxRateReducedPercent) || preset.taxRateReducedPercent,
      });
      setXmlPreview({ schema: preview.schema, xml: preview.xml });
    } catch {
      onShowToast('Strežnik za predogled XML trenutno ni dosegljiv.', 'error');
    } finally {
      setLoadingXml(false);
    }
  };

  const buildPremisePayload = () => ({
    country: fiscalCountry,
    env: fiscalEnv,
    companyTaxId: receiptTaxId.trim(),
    businessPremiseId: businessPremiseId.trim() || preset.premisePlaceholder,
    street: premiseStreet.trim(),
    houseNumber: premiseHouseNumber.trim(),
    postalCode: premisePostalCode.trim(),
    city: premiseCity.trim(),
    cadastralNumber: premiseCadastralNumber.trim(),
    buildingNumber: premiseBuildingNumber.trim(),
    buildingSectionNumber: premiseBuildingSectionNumber.trim(),
    workingHours: premiseWorkingHours.trim(),
    validityDate: premiseValidityDate,
  });

  const handleEchoPing = async () => {
    if (!authEmail) {
      onShowToast('Najprej se prijavite z Google računom.', 'warning');
      return;
    }
    const targetEnv: 'test' | 'production' = fiscalEnv === 'production' ? 'production' : 'test';
    setEchoLoading(true);
    setEchoResult(null);
    try {
      const res = await sendFiscalEcho(fiscalCountry, targetEnv);
      setEchoResult({
        ok: res.ok,
        text: res.ok
          ? res.message || 'Povezava uspešna.'
          : res.error || res.message || 'Povezava ni uspela.',
      });
    } finally {
      setEchoLoading(false);
    }
  };

  const handlePreviewPremiseXml = async () => {
    if (!authEmail) {
      onShowToast('Najprej se prijavite z Google računom.', 'warning');
      return;
    }
    setPremiseBusy(true);
    try {
      const res = await previewBusinessPremiseXml(buildPremisePayload());
      if (!res.ok || !res.xml) {
        setPremiseFeedback({ ok: false, text: res.error || 'Napaka pri pripravi XML.' });
        return;
      }
      setXmlPreview({
        schema: `${res.schema || 'Prijava prostora'}${res.signed ? ' • XMLDSig podpisano' : ' • nepodpisano (brez .p12)'}`,
        xml: res.xml,
      });
    } finally {
      setPremiseBusy(false);
    }
  };

  const handleRegisterPremise = async () => {
    if (!authEmail) {
      onShowToast('Najprej se prijavite z Google računom.', 'warning');
      return;
    }
    setPremiseBusy(true);
    setPremiseFeedback(null);
    try {
      const res = await registerBusinessPremise(buildPremisePayload());
      if (!res.ok) {
        setPremiseFeedback({ ok: false, text: res.error || 'Prijava poslovnega prostora ni uspela.' });
        return;
      }
      const regAt = res.registeredAt || new Date().toISOString();
      setPremiseRegisteredAt(regAt);
      setPremiseFeedback({ ok: true, text: res.message || 'Poslovni prostor je pripravljen.' });
      onSaveSettings({
        ...settings,
        fiscalCountry,
        fiscalEnv,
        premiseStreet: premiseStreet.trim(),
        premiseHouseNumber: premiseHouseNumber.trim(),
        premisePostalCode: premisePostalCode.trim(),
        premiseCity: premiseCity.trim(),
        premiseCadastralNumber: premiseCadastralNumber.trim(),
        premiseBuildingNumber: premiseBuildingNumber.trim(),
        premiseBuildingSectionNumber: premiseBuildingSectionNumber.trim(),
        premiseWorkingHours: premiseWorkingHours.trim(),
        premiseRegisteredAt: regAt,
      });
      onShowToast('Prijava poslovnega prostora obdelana.', 'success');
    } finally {
      setPremiseBusy(false);
    }
  };

  // Save Settings handler
  const handleSaveAllSettings = () => {
    if (!name.trim()) {
      setNameError('Ime lokala ne sme biti prazno.');
      onShowToast('Vnesite ime lokala.', 'error');
      return;
    }
    setNameError('');

    const parsedTax = parseDecimalSl(taxRatePercent);
    const parsedReducedTax = parseDecimalSl(taxRateReducedPercent);
    const parsedSC = parseDecimalSl(serviceChargePercent);
    const parsedWarn = parseInt(kdsWarnMinutes, 10);
    const parsedLate = parseInt(kdsLateMinutes, 10);

    if (
      !Number.isFinite(parsedTax) ||
      parsedTax < 0 ||
      parsedTax > 100 ||
      !Number.isFinite(parsedReducedTax) ||
      parsedReducedTax < 0 ||
      parsedReducedTax > 100
    ) {
      onShowToast('Vnesite veljavno stopnjo DDV v odstotkih (0–100 %).', 'error');
      return;
    }

    if (isNaN(parsedWarn) || parsedWarn < 1 || parsedWarn > 60 || isNaN(parsedLate) || parsedLate <= parsedWarn) {
      setKdsError('Zamuda mora biti večja od opozorila.');
      return;
    }
    setKdsError('');

    const updated: RestaurantSettings = {
      ...settings,
      name: name.trim(),
      restaurantName: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
      taxRatePercent: authEmail ? parsedTax : settings.taxRatePercent,
      taxRateReducedPercent: authEmail ? parsedReducedTax : settings.taxRateReducedPercent,
      serviceChargeEnabled: authEmail ? serviceChargeEnabled : settings.serviceChargeEnabled,
      serviceChargePercent: authEmail
        ? !Number.isFinite(parsedSC) || parsedSC < 0 || parsedSC > 100
          ? 0
          : parsedSC
        : settings.serviceChargePercent,
      receiptHeader: authEmail ? receiptHeader.trim() : settings.receiptHeader,
      receiptFooter: authEmail ? receiptFooter.trim() : settings.receiptFooter,
      receiptTaxId: authEmail ? receiptTaxId.trim() : settings.receiptTaxId,
      businessPremiseId: authEmail ? (businessPremiseId.trim() || preset.premisePlaceholder) : settings.businessPremiseId,
      deviceId: authEmail ? (deviceId.trim() || preset.devicePlaceholder) : settings.deviceId,
      fiscalCountry: authEmail ? fiscalCountry : settings.fiscalCountry,
      fiscalEnv: authEmail ? fiscalEnv : settings.fiscalEnv,
      fiscalOfflineMode: authEmail ? fiscalOfflineMode : settings.fiscalOfflineMode,
      internalActNumber: authEmail ? internalActNumber.trim() : settings.internalActNumber,
      premiseStreet: authEmail ? premiseStreet.trim() : settings.premiseStreet,
      premiseHouseNumber: authEmail ? premiseHouseNumber.trim() : settings.premiseHouseNumber,
      premisePostalCode: authEmail ? premisePostalCode.trim() : settings.premisePostalCode,
      premiseCity: authEmail ? premiseCity.trim() : settings.premiseCity,
      premiseCadastralNumber: authEmail ? premiseCadastralNumber.trim() : settings.premiseCadastralNumber,
      premiseBuildingNumber: authEmail ? premiseBuildingNumber.trim() : settings.premiseBuildingNumber,
      premiseBuildingSectionNumber: authEmail ? premiseBuildingSectionNumber.trim() : settings.premiseBuildingSectionNumber,
      premiseWorkingHours: authEmail ? premiseWorkingHours.trim() : settings.premiseWorkingHours,
      premiseRegisteredAt: authEmail ? premiseRegisteredAt : settings.premiseRegisteredAt,
      kdsWarnMinutes: parsedWarn,
      kdsLateMinutes: parsedLate,
      registerTileStyle,
      printerPaperWidth,
      autoLockMinutes: Math.max(0, Math.min(120, Math.round(Number(autoLockMinutes) || 0))),
      vkrSerialNumber: authEmail ? vkrSerialNumber.trim() : settings.vkrSerialNumber,
      workTimeBreakMode,
      workTimeReviewDay: Math.min(7, Math.max(0, Math.round(Number(workTimeReviewDay) || 0))),
      preventClockOutWithOpenOrders,
      requireClockInForSales,
      maxDailyHours: Math.min(24, Math.max(1, parseDecimalSl(String(maxDailyHours)) || 13)),
      minRestHours: Math.min(24, Math.max(0, parseDecimalSl(String(minRestHours)) || 11)),
    };

    onSaveSettings(updated);
    onShowToast('Nastavitve so uspešno shranjene', 'success');
  };

  // Add / Edit Operator
  const handleOpenOpModal = (op?: Operator) => {
    if (!authEmail) {
      onShowToast('Upravljanje operaterjev in PIN kod je na voljo po prijavi z Google računom.', 'warning');
      return;
    }
    if (op) {
      setEditingOp(op);
      setOpName(op.name);
      setOpRole(op.role || 'server');
      setOpTaxId(op.taxId || '');
      setOpPin(op.pin || '1234');
      setOpEmploymentType(op.employmentType || 'full_time');
      setOpDailyHours(String(op.dailyHours ?? (op.employmentType === 'hours_per_day' ? 4 : 8)));
      setOpIrregular(Boolean(op.irregularWorkTime));
      setOpWorkControl(op.workTimeControl || 'none');
      setOpMaxAnnualOvertime(String(op.maxAnnualOvertimeHours ?? 170));
      setOpTrackStart(op.workTimeTrackStartDate || '');
      setOpNoTransport(Boolean(op.noPaidTransport));
      setOpPermissions(getOperatorPermissions(op));
    } else {
      setEditingOp(null);
      setOpName('');
      setOpRole('server');
      setOpTaxId('');
      setOpPin('1234');
      setOpEmploymentType('full_time');
      setOpDailyHours('4');
      setOpIrregular(true);
      setOpWorkControl('none');
      setOpMaxAnnualOvertime('170');
      setOpTrackStart('');
      setOpNoTransport(false);
      setOpPermissions({ ...ROLE_DEFAULT_PERMISSIONS.server });
    }
    setPinError('');
    setIsOpModalOpen(true);
  };

  const handleSaveOperator = () => {
    if (!opName.trim()) {
      onShowToast('Ime operaterja je obvezno', 'error');
      return;
    }
    if (!/^\d{4}$/.test(opPin.trim())) {
      setPinError('PIN mora vsebovati 4 števke.');
      return;
    }
    setPinError('');

    const words = opName.trim().split(/\s+/);
    const initials = words.length > 1 
      ? (words[0][0] + words[words.length - 1][0]).toUpperCase()
      : opName.trim().slice(0, 2).toUpperCase();

    let updated: Operator[];
    if (editingOp) {
      updated = operators.map((o) =>
        o.id === editingOp.id
          ? {
              ...o,
              name: opName.trim(),
              initials,
              role: opRole,
              pin: opPin.trim(),
              taxId: opTaxId.trim(),
              employmentType: opEmploymentType,
              dailyHours: Math.min(24, Math.max(1, parseDecimalSl(String(opDailyHours)) || 4)),
              irregularWorkTime: opIrregular,
              workTimeControl: opWorkControl,
              maxAnnualOvertimeHours: Math.min(
                230,
                Math.max(0, Math.round(Number(opMaxAnnualOvertime) || 170))
              ),
              workTimeTrackStartDate: opTrackStart.trim() ? opTrackStart.trim() : undefined,
              noPaidTransport: opNoTransport,
              permissions: { ...opPermissions },
            }
          : o
      );
    } else {
      const newOp: Operator = {
        id: `op-${Date.now()}`,
        name: opName.trim(),
        initials,
        role: opRole,
        pin: opPin.trim(),
        taxId: opTaxId.trim(),
        employmentType: opEmploymentType,
        dailyHours: Math.min(24, Math.max(1, parseDecimalSl(String(opDailyHours)) || 4)),
        irregularWorkTime: opIrregular,
        workTimeControl: opWorkControl,
        maxAnnualOvertimeHours: Math.min(
          230,
          Math.max(0, Math.round(Number(opMaxAnnualOvertime) || 170))
        ),
        workTimeTrackStartDate: opTrackStart.trim() ? opTrackStart.trim() : undefined,
        noPaidTransport: opNoTransport,
        permissions: { ...opPermissions },
        active: true,
      };
      updated = [...operators, newOp];
    }

    onSaveOperators(updated);
    setIsOpModalOpen(false);
    onShowToast(`Operater ${opName} je shranjen`, 'success');
  };

  const handleDeleteOperator = (opId: string) => {
    if (operators.length <= 1) {
      onShowToast('Zadnjega operaterja ni mogoče izbrisati', 'error');
      return;
    }
    const updated = operators.filter((o) => o.id !== opId);
    onSaveOperators(updated);
    onShowToast('Operater odstranjen', 'info');
  };

  return (
    <div className="flex-1 flex flex-col p-4 lg:p-6 max-w-[1440px] w-full mx-auto overflow-y-auto">
      {/* Header */}
      <div className="flex justify-between items-center pb-4 border-b border-[#DEDFD8]">
        <div>
          <h1 className="text-[24px] font-semibold text-[#282824] leading-tight">
            Nastavitve
          </h1>
          <p className="text-[13px] text-[#63635D] mt-0.5">
            Podatki lokala, stopnje DDV, računi, dostop osebja in varnostne kopije
          </p>
        </div>

        <button
          onClick={handleSaveAllSettings}
          className="h-[40px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] transition-colors"
        >
          Shrani spremembe
        </button>
      </div>

      <div className="my-6 flex flex-col gap-8">
        {/* 1. Restaurant Identity */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#DEDFD8]">
            <Building2 className="w-5 h-5 text-[#3D580B]" />
            <h2 className="text-[17px] font-bold text-[#282824]">
              Podatki o lokalu
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px]">
            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Ime lokala *
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (e.target.value.trim()) setNameError('');
                }}
                placeholder="Vnesite ime lokala"
                className={`h-[40px] px-3 w-full rounded border text-[14px] ${
                  nameError || !name.trim() ? 'border-[#AD3030] bg-[#FDECEC]/30' : 'border-[#DEDFD8]'
                }`}
              />
              {(nameError || !name.trim()) && (
                <span className="text-[11px] text-[#AD3030] mt-1 block">
                  {nameError || 'Ime lokala je obvezno.'}
                </span>
              )}
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Telefonska številka
              </label>
              <input
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="font-medium text-[#282824] block mb-1">
                Naslov
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Valuta
              </label>
              <input
                type="text"
                disabled
                value="EUR (€) - Enotna valuta"
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] text-[#63635D]"
              />
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Časovni pas
              </label>
              <input
                type="text"
                disabled
                value={settings.timezone}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] text-[#63635D]"
              />
            </div>
          </div>
        </div>

        {/* Auth Gate for Tax, Fiscal, eInvoice & Operator PINs */}
        {!authEmail ? (
          <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-[#282824]">
                <ShieldCheck className="w-5 h-5 text-[#3D580B]" />
                <h2 className="text-[17px] font-bold">
                  Davčne nastavitve, fiskalizacija, eRačuni in PIN operaterjev so zaklenjeni
                </h2>
              </div>
              <p className="text-[13px] text-[#63635D]">
                Zaradi varnosti so nastavitve DDV, FURS/CIS potrdil, eRačunov ter dodajanje in urejanje PIN kod operaterjev dostopni šele po prijavi z Google računom.
              </p>
            </div>
            {onSignInCloud && (
              <button
                type="button"
                disabled={authSigningIn}
                onClick={onSignInCloud}
                className="h-[42px] px-5 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-60 disabled:cursor-wait shrink-0"
              >
                {authSigningIn ? 'Prijava…' : 'Prijava z Google računom'}
              </button>
            )}
          </div>
        ) : (
        <>
        {/* 2. Tax & Service Charge */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#DEDFD8]">
            <Percent className="w-5 h-5 text-[#3D580B]" />
            <h2 className="text-[17px] font-bold text-[#282824]">
              DDV in postrežnina
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Znižana stopnja DDV (%)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={taxRateReducedPercent}
                onChange={(e) => setTaxRateReducedPercent(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px] font-bold tabular-nums"
              />
              <span className="text-[11px] text-[#63635D] mt-0.5 block">
                Hrana in brezalkoholne pijače (vključeno v ceno).
              </span>
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Splošna stopnja DDV (%)
              </label>
              <input
                type="text"
                inputMode="decimal"
                value={taxRatePercent}
                onChange={(e) => setTaxRatePercent(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px] font-bold tabular-nums"
              />
              <span className="text-[11px] text-[#63635D] mt-0.5 block">
                Alkoholne pijače in ostale storitve (vključeno v ceno).
              </span>
            </div>

            <div className="flex flex-col gap-2">
              <label className="font-medium text-[#282824] block">
                Postrežnina (dodatek)
              </label>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={serviceChargeEnabled}
                    onChange={(e) => setServiceChargeEnabled(e.target.checked)}
                    className="text-[#3D580B] focus:ring-[#3D580B]"
                  />
                  <span className="text-[13px] font-semibold text-[#282824]">
                    Vključi postrežnino
                  </span>
                </label>

                {serviceChargeEnabled && (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      inputMode="decimal"
                      value={serviceChargePercent}
                      onChange={(e) => setServiceChargePercent(e.target.value)}
                      className="h-[36px] w-20 px-2 rounded border border-[#DEDFD8] text-[13px] font-bold text-center tabular-nums"
                    />
                    <span className="text-[13px] text-[#63635D]">%</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* 3. Receipt & SI/HR Fiscalization */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DEDFD8]">
            <div className="flex items-center gap-2">
              <Receipt className="w-5 h-5 text-[#3D580B]" />
              <h2 className="text-[17px] font-bold text-[#282824]">
                Fiskalizacija in nastavitve računa ({preset.shortLabel})
              </h2>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleOpenXmlPreview}
                disabled={loadingXml}
                className="h-[34px] px-3 rounded-md border border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5"
              >
                <FileCode2 className="w-3.5 h-3.5" />
                {loadingXml ? 'Pripravljam XML…' : 'Predogled SOAP / XML'}
              </button>
              <button
                type="button"
                onClick={() => void refreshServerStatus()}
                disabled={checkingServer}
                className="h-[34px] px-2.5 rounded-md border border-[#DEDFD8] bg-white text-[12px] text-[#63635D] hover:bg-[#F7F6F3] flex items-center gap-1"
                title="Preveri povezavo z backendom"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${checkingServer ? 'animate-spin' : ''}`} />
                Status
              </button>
            </div>
          </div>

          {/* Country Preset Switcher */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {(['SI', 'HR'] as FiscalCountry[]).map((code) => {
              const p = FISCAL_COUNTRY_PRESETS[code];
              const active = fiscalCountry === code;
              return (
                <button
                  key={code}
                  type="button"
                  onClick={() => handleSwitchCountry(code)}
                  className={`p-3.5 rounded-lg border text-left transition-colors ${
                    active
                      ? 'bg-[#EDF3E4] border-[#3D580B] text-[#282824]'
                      : 'bg-white border-[#DEDFD8] text-[#63635D] hover:bg-[#F7F6F3]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[14px] text-[#282824]">{p.label}</span>
                    {active && <Check className="w-4 h-4 text-[#3D580B]" />}
                  </div>
                  <p className="text-[11px] mt-1">
                    Stopnje {p.taxLabel}: {formatPercentSl(p.taxRateReducedPercent)} / {formatPercentSl(p.taxRatePercent)} • Oznake: {p.code1Label} / {p.code2Label} • Offline rok: {p.offlineDeadlineLabel}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Self-service per-user .p12 / .pfx certificate vault */}
          <div className="p-4 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#3D580B]" />
                <span className="text-[14px] font-bold text-[#282824]">
                  Vaše digitalno potrdilo ({fiscalCountry === 'HR' ? 'FINA .p12 / .pfx' : 'FURS .p12 / .pfx'})
                </span>
              </div>
              {tenantCert ? (
                <span
                  className={`text-[11px] font-semibold px-2 py-0.5 rounded ${
                    tenantCert.expired
                      ? 'bg-[#FDECEC] text-[#AD3030]'
                      : tenantCert.daysUntilExpiry <= 60
                      ? 'bg-[#FFF2D1] text-[#825400]'
                      : 'bg-[#EAF5EE] text-[#256044]'
                  }`}
                >
                  {tenantCert.expired
                    ? 'Poteklo'
                    : `Veljavno še ${tenantCert.daysUntilExpiry} ${pluralDays(tenantCert.daysUntilExpiry)}`}
                </span>
              ) : (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-white border border-[#DEDFD8] text-[#63635D]">
                  Ni naloženo (sandbox način)
                </span>
              )}
            </div>

            {!authEmail ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-[#63635D]">
                  Vsako podjetje samo naloži svoje potrdilo (.p12 / .pfx). Za varno shranjevanje se najprej prijavite z Google računom.
                </p>
                {onSignInCloud && (
                  <button
                    type="button"
                    disabled={authSigningIn}
                    onClick={onSignInCloud}
                    className="h-[34px] px-3 rounded-md bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] disabled:opacity-60 disabled:cursor-wait shrink-0"
                  >
                    {authSigningIn ? 'Prijava…' : 'Prijava z Google računom'}
                  </button>
                )}
              </div>
            ) : tenantCert && !replacingCert ? (
              <div className="bg-white rounded-md border border-[#DEDFD8] p-3.5 flex flex-col gap-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[12px]">
                  <div>
                    <span className="text-[#63635D] block text-[11px]">Imetnik</span>
                    <span className="font-semibold text-[#282824]">{tenantCert.subjectName}</span>
                  </div>
                  <div>
                    <span className="text-[#63635D] block text-[11px]">Izdajatelj</span>
                    <span className="font-medium text-[#282824]">{tenantCert.issuerName}</span>
                  </div>
                  <div>
                    <span className="text-[#63635D] block text-[11px]">Velja do</span>
                    <span className="font-medium tabular-nums text-[#282824]">
                      {new Date(tenantCert.validTo).toLocaleDateString('sl-SI')}
                    </span>
                  </div>
                  <div>
                    <span className="text-[#63635D] block text-[11px]">Datoteka / Algoritem</span>
                    <span className="font-mono text-[11px] text-[#282824]">
                      {tenantCert.fileName} • {tenantCert.algorithm}
                    </span>
                  </div>
                </div>

                {serverStatus?.vaultKeyPersistent === false && (
                  <p className="text-[11px] text-[#825400] bg-[#FFF2D1] border border-[#825400]/20 rounded px-2.5 py-1.5">
                    Opomba za skrbnika: nastavite strežniško spremenljivko FISCAL_VAULT_KEY, da shranjena potrdila ostanejo odklenjena tudi po ponovnem zagonu strežnika.
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[#DEDFD8]">
                  <button
                    type="button"
                    disabled={testingCert}
                    onClick={() => void handleTestCertificate()}
                    className="h-[34px] px-3 rounded-md bg-[#3D580B] text-white text-[12px] font-semibold hover:bg-[#314609] disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    {testingCert ? 'Preverjam…' : 'Testiraj potrdilo'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReplacingCert(true);
                      setCertFeedback(null);
                    }}
                    className="h-[34px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3]"
                  >
                    Zamenjaj potrdilo
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveCert(true)}
                    className="h-[34px] px-3 rounded-md border border-[#AD3030]/40 bg-white text-[12px] font-medium text-[#AD3030] hover:bg-[#FDECEC] ml-auto"
                  >
                    Odstrani
                  </button>
                </div>
              </div>
            ) : (
              <div className="bg-white rounded-md border border-[#DEDFD8] p-3.5 flex flex-col gap-3">
                <p className="text-[12px] text-[#63635D] leading-relaxed">
                  {fiscalCountry === 'HR'
                    ? 'Naložite svoj aplikacijski certifikat FINA (.p12 / .pfx) in vpišite geslo, ki ste ga določili ob prevzemu pri FINA. Datoteka se šifrira posebej za vaš račun in geslo se ne vrača v brskalnik.'
                    : 'Naložite svoje namensko digitalno potrdilo FURS (.p12 / .pfx), ki ga brezplačno prevzamete prek eDavkov (obrazec DPR-PridobitevDP). Datoteka se šifrira posebej za vaš račun in geslo se ne vrača v brskalnik.'}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
                  <div>
                    <label className="font-medium text-[#282824] block mb-1 text-[12px]">
                      Datoteka potrdila (.p12 / .pfx)
                    </label>
                    <label className="h-[40px] px-3 w-full rounded border border-dashed border-[#DEDFD8] bg-[#F7F6F3] hover:bg-[#ecebe6] cursor-pointer flex items-center gap-2 text-[12px] text-[#282824]">
                      <Upload className="w-4 h-4 text-[#3D580B] shrink-0" />
                      <span className="truncate">
                        {certFile ? certFile.name : 'Izberite datoteko .p12 ali .pfx'}
                      </span>
                      <input
                        type="file"
                        accept=".p12,.pfx"
                        className="hidden"
                        onChange={(e) => {
                          setCertFile(e.target.files?.[0] || null);
                          setCertFeedback(null);
                        }}
                      />
                    </label>
                  </div>

                  <div>
                    <label className="font-medium text-[#282824] block mb-1 text-[12px]">
                      Geslo potrdila
                    </label>
                    <div className="relative">
                      <input
                        type={showCertPassword ? 'text' : 'password'}
                        value={certPassword}
                        onChange={(e) => {
                          setCertPassword(e.target.value);
                          setCertFeedback(null);
                        }}
                        placeholder="Geslo datoteke .p12"
                        className="h-[40px] pl-3 pr-9 w-full rounded border border-[#DEDFD8] text-[13px]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowCertPassword((v) => !v)}
                        className="absolute right-2.5 top-2.5 text-[#63635D] hover:text-[#282824]"
                        aria-label={showCertPassword ? 'Skrij geslo' : 'Prikaži geslo'}
                      >
                        {showCertPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={uploadingCert}
                    onClick={() => void handleUploadCertificate()}
                    className="h-[38px] px-4 rounded-md bg-[#3D580B] text-white text-[13px] font-semibold hover:bg-[#314609] disabled:opacity-50 flex items-center gap-1.5"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    {uploadingCert ? 'Preverjam potrdilo…' : 'Naloži in preveri potrdilo'}
                  </button>
                  {tenantCert && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplacingCert(false);
                        setCertFile(null);
                        setCertPassword('');
                        setCertFeedback(null);
                      }}
                      className="h-[38px] px-3 rounded-md border border-[#DEDFD8] text-[13px] text-[#63635D] hover:bg-[#F7F6F3]"
                    >
                      Prekliči
                    </button>
                  )}
                </div>
              </div>
            )}

            {certFeedback && (
              <div
                className={`text-[12px] px-3 py-2 rounded border ${
                  certFeedback.type === 'ok'
                    ? 'bg-[#EAF5EE] border-[#256044]/20 text-[#256044]'
                    : 'bg-[#FDECEC] border-[#AD3030]/20 text-[#AD3030]'
                }`}
              >
                {certFeedback.text}
              </div>
            )}

            {confirmRemoveCert && (
              <div className="p-3 rounded-md bg-[#FDECEC] border border-[#AD3030]/25 flex flex-wrap items-center justify-between gap-2 text-[12px]">
                <span className="text-[#AD3030] font-medium">
                  Ali res želite odstraniti shranjeno potrdilo s strežnika?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmRemoveCert(false)}
                    className="h-[32px] px-3 rounded border border-[#DEDFD8] bg-white text-[#282824]"
                  >
                    Prekliči
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCertificate()}
                    className="h-[32px] px-3 rounded bg-[#AD3030] text-white font-semibold"
                  >
                    Odstrani
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Environment Switcher + Echo Test + Business Premise Registration */}
          <div className="p-4 rounded-lg border border-[#DEDFD8] bg-white flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#DEDFD8]">
              <div>
                <h3 className="text-[14px] font-bold text-[#282824]">
                  Okolje pošiljanja in prijava poslovnega prostora
                </h3>
                <p className="text-[11px] text-[#63635D]">
                  Strežnik uporablja izključno uradne naslove {fiscalCountry === 'HR' ? 'Porezne uprave (CIS)' : 'FURS'} prek mTLS in vašega naloženega .p12 potrdila.
                </p>
              </div>
              <button
                type="button"
                disabled={echoLoading || !authEmail}
                onClick={() => void handleEchoPing()}
                className="h-[34px] px-3 rounded-md border border-[#DEDFD8] bg-[#F7F6F3] text-[12px] font-semibold text-[#282824] hover:bg-[#ecebe6] disabled:opacity-40"
              >
                {echoLoading ? 'Kličem strežnik…' : 'Echo test povezave'}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[12px]">
              {([
                ['sandbox', 'Sandbox (lokalno)', 'Brez pošiljanja na davčni strežnik'],
                ['test', `${preset.authority} Test`, 'Uradno testno okolje (mTLS)'],
                ['production', 'Produkcija (v živo)', 'Prava zakonska fiskalizacija'],
              ] as const).map(([key, title, sub]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFiscalEnv(key)}
                  className={`p-2.5 rounded-md border text-left transition-colors ${
                    fiscalEnv === key
                      ? key === 'production'
                        ? 'bg-[#FDECEC] border-[#AD3030] text-[#282824]'
                        : 'bg-[#EDF3E4] border-[#3D580B] text-[#282824]'
                      : 'bg-white border-[#DEDFD8] text-[#63635D] hover:bg-[#F7F6F3]'
                  }`}
                >
                  <span className="font-bold block text-[12px] text-[#282824]">{title}</span>
                  <span className="text-[11px]">{sub}</span>
                </button>
              ))}
            </div>

            {echoResult && (
              <div
                className={`text-[12px] px-3 py-2 rounded border ${
                  echoResult.ok
                    ? 'bg-[#EAF5EE] border-[#256044]/20 text-[#256044]'
                    : 'bg-[#FDECEC] border-[#AD3030]/20 text-[#AD3030]'
                }`}
              >
                {echoResult.text}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-[12px] pt-1">
              <div className="sm:col-span-2">
                <label className="font-medium text-[#282824] block mb-1">Ulica poslovnega prostora</label>
                <input
                  type="text"
                  value={premiseStreet}
                  onChange={(e) => setPremiseStreet(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
              <div>
                <label className="font-medium text-[#282824] block mb-1">Hišna št.</label>
                <input
                  type="text"
                  value={premiseHouseNumber}
                  onChange={(e) => setPremiseHouseNumber(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
              <div>
                <label className="font-medium text-[#282824] block mb-1">Poštna št.</label>
                <input
                  type="text"
                  value={premisePostalCode}
                  onChange={(e) => setPremisePostalCode(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-[#282824] block mb-1">Kraj / Mesto</label>
                <input
                  type="text"
                  value={premiseCity}
                  onChange={(e) => setPremiseCity(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-[#282824] block mb-1">Datum začetka veljavnosti</label>
                <input
                  type="date"
                  value={premiseValidityDate}
                  onChange={(e) => setPremiseValidityDate(e.target.value)}
                  className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              {fiscalCountry === 'SI' ? (
                <>
                  <div>
                    <label className="font-medium text-[#282824] block mb-1">Katastrska občina</label>
                    <input
                      type="text"
                      value={premiseCadastralNumber}
                      onChange={(e) => setPremiseCadastralNumber(e.target.value)}
                      placeholder="npr. 1725"
                      className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                    />
                  </div>
                  <div>
                    <label className="font-medium text-[#282824] block mb-1">Št. stavbe</label>
                    <input
                      type="text"
                      value={premiseBuildingNumber}
                      onChange={(e) => setPremiseBuildingNumber(e.target.value)}
                      placeholder="npr. 142"
                      className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="font-medium text-[#282824] block mb-1">Št. dela stavbe</label>
                    <input
                      type="text"
                      value={premiseBuildingSectionNumber}
                      onChange={(e) => setPremiseBuildingSectionNumber(e.target.value)}
                      placeholder="npr. 1"
                      className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                    />
                  </div>
                </>
              ) : (
                <div className="sm:col-span-4">
                  <label className="font-medium text-[#282824] block mb-1">Radno vrijeme (HR CIS)</label>
                  <input
                    type="text"
                    value={premiseWorkingHours}
                    onChange={(e) => setPremiseWorkingHours(e.target.value)}
                    placeholder="Pon-Ned 08:00-22:00"
                    className="h-[38px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={premiseBusy || !authEmail}
                  onClick={() => void handleRegisterPremise()}
                  className="h-[36px] px-4 rounded-md bg-[#282824] text-white text-[12px] font-semibold hover:bg-black disabled:opacity-40"
                >
                  {premiseBusy ? 'Obdelujem…' : 'Prijavi poslovni prostor'}
                </button>
                <button
                  type="button"
                  disabled={premiseBusy || !authEmail}
                  onClick={() => void handlePreviewPremiseXml()}
                  className="h-[36px] px-3 rounded-md border border-[#DEDFD8] bg-white text-[12px] font-medium text-[#282824] hover:bg-[#F7F6F3] disabled:opacity-40"
                >
                  Predogled XML prijave
                </button>
              </div>
              {premiseRegisteredAt && (
                <span className="text-[11px] text-[#256044] font-medium">
                  Zadnja prijava: {new Date(premiseRegisteredAt).toLocaleDateString('sl-SI')}
                </span>
              )}
            </div>

            {premiseFeedback && (
              <div
                className={`text-[12px] px-3 py-2 rounded border ${
                  premiseFeedback.ok
                    ? 'bg-[#EAF5EE] border-[#256044]/20 text-[#256044]'
                    : 'bg-[#FDECEC] border-[#AD3030]/20 text-[#AD3030]'
                }`}
              >
                {premiseFeedback.text}
              </div>
            )}
          </div>

          {/* Offline Queue Controls */}
          <div className="p-3.5 rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-start gap-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={fiscalOfflineMode}
                onChange={(e) => setFiscalOfflineMode(e.target.checked)}
                className="mt-1 accent-[#825400]"
              />
              <div>
                <span className="text-[13px] font-semibold text-[#282824] flex items-center gap-1.5">
                  <CloudOff className="w-4 h-4 text-[#825400]" />
                  Offline način (čakalna vrsta za izpad interneta)
                </span>
                <span className="text-[11px] text-[#63635D] block">
                  Novi računi se izdajo samo z {preset.code1Label} (brez {preset.code2Label}) in se shranijo v čakalno vrsto za naknadno pošiljanje ({preset.offlineDeadlineLabel}).
                </span>
              </div>
            </label>

            <div className="flex items-center gap-2 shrink-0">
              <span
                className={`text-[12px] font-semibold px-2 py-1 rounded ${
                  pendingFiscalOrders.length > 0
                    ? 'bg-[#FFF2D1] text-[#825400]'
                    : 'bg-white text-[#63635D] border border-[#DEDFD8]'
                }`}
              >
                V vrsti: {pendingFiscalOrders.length}
              </span>
              <button
                type="button"
                disabled={syncingQueue || pendingFiscalOrders.length === 0}
                onClick={() => void handleSyncQueueClick()}
                className="h-[36px] px-3 rounded-md bg-[#282824] text-white text-[12px] font-semibold hover:bg-black disabled:opacity-40 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                {syncingQueue ? 'Pošiljam…' : 'Pošlji čakalno vrsto'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-[13px]">
            <div>
              <label className="font-medium text-[#282824] block mb-1">
                {preset.taxIdLabel}
              </label>
              <input
                type="text"
                value={receiptTaxId}
                onChange={(e) => setReceiptTaxId(e.target.value)}
                placeholder={preset.taxIdPlaceholder}
                className={`h-[40px] px-3 w-full rounded border text-[14px] ${
                  receiptTaxId.trim().length > 0 && taxIdCheck.valid ? 'border-[#DEDFD8]' : 'border-[#AD3030]'
                }`}
              />
              <span
                className={`text-[11px] mt-0.5 block ${
                  receiptTaxId.trim().length > 0 && taxIdCheck.valid ? 'text-[#256044]' : 'text-[#AD3030]'
                }`}
              >
                {receiptTaxId.trim().length > 0
                  ? taxIdCheck.message
                  : 'Obvezno polje — prazna davčna številka ni veljavna.'}
              </span>
              {fiscalCountry === 'SI' &&
                taxIdCheck.valid &&
                !hasValidSiTaxIdCheckDigit(receiptTaxId) && (
                  <span className="text-[11px] mt-0.5 block text-[#825400]">
                    Opomba: kontrolna števka (mod 11) se ne ujema — preverite, ali ne gre za tipkarsko napako (za demo način velja).
                  </span>
                )}
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Oznaka poslovnega prostora
              </label>
              <input
                type="text"
                value={businessPremiseId}
                onChange={(e) => setBusinessPremiseId(e.target.value)}
                placeholder={preset.premisePlaceholder}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>

            <div>
              <label className="font-medium text-[#282824] block mb-1">
                Oznaka elektronske naprave
              </label>
              <input
                type="text"
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                placeholder={preset.devicePlaceholder}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>

            {fiscalCountry === 'HR' ? (
              <div className="sm:col-span-3 flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <label className="font-medium text-[#282824] block mb-1">
                    Oznaka internega akta (Fiskalizacija HR)
                  </label>
                  <input
                    type="text"
                    value={internalActNumber}
                    onChange={(e) => setInternalActNumber(e.target.value)}
                    placeholder="IA-2026-01"
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setInternalActOpen(true)}
                  className="h-[40px] px-3.5 rounded-md border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] font-semibold text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5 shrink-0"
                >
                  <FileText className="w-4 h-4 text-[#3D580B]" />
                  Interni akt (izpis)
                </button>
              </div>
            ) : (
              <div className="sm:col-span-3 space-y-3">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Serijska številka VKR (Vezana knjiga računov — ob daljšem izpadu)
                  </label>
                  <input
                    type="text"
                    value={vkrSerialNumber}
                    onChange={(e) => setVkrSerialNumber(e.target.value)}
                    placeholder="npr. VKR-2026-000123"
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px] font-mono"
                  />
                </div>
                <VkrRegisterSection defaultSerial={vkrSerialNumber} onShowToast={onShowToast} />
              </div>
            )}

            <div className="sm:col-span-3">
              <label className="font-medium text-[#282824] block mb-1">
                Pozdrav v glavi računa
              </label>
              <input
                type="text"
                value={receiptHeader}
                onChange={(e) => setReceiptHeader(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>

            <div className="sm:col-span-3">
              <label className="font-medium text-[#282824] block mb-1">
                Sporočilo v nogi računa
              </label>
              <input
                type="text"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[14px]"
              />
            </div>
          </div>
        </div>

        {/* 3b. eRačuni (UBL 2.1 / e-SLOG 2.0 / UJP kvota) */}
        <EInvoiceSettingsSection settings={settings} onShowToast={onShowToast} />

        {/* 4. Staff Operators Manager */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between pb-2 border-b border-[#DEDFD8]">
            <div className="flex items-center gap-2">
              <Users className="w-5 h-5 text-[#3D580B]" />
              <h2 className="text-[17px] font-bold text-[#282824]">
                Operaterji ({operators.length})
              </h2>
            </div>
            <button
              onClick={() => handleOpenOpModal()}
              className="h-[34px] px-3 rounded-md bg-[#282824] text-white text-[12px] font-semibold hover:bg-black flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              Dodaj operaterja
            </button>
          </div>

          <div className="border border-[#DEDFD8] rounded-lg divide-y divide-[#DEDFD8]">
            {operators.map((op) => (
              <div
                key={op.id}
                className="p-3.5 flex items-center justify-between hover:bg-[#F7F6F3]"
              >
                <div>
                  <span className="font-bold text-[14px] text-[#282824]">
                    {op.name}
                  </span>
                  <div className="flex items-center gap-2 text-[12px] text-[#63635D] mt-0.5">
                    <span className="font-medium">
                      {op.role === 'manager'
                        ? 'Vodja'
                        : op.role === 'cashier'
                        ? 'Blagajnik'
                        : 'Natakar'}
                    </span>
                    <span>• PIN: ••••</span>
                    <span className="text-[11px]">
                      •{' '}
                      {op.employmentType === 'hours_per_day'
                        ? `${op.dailyHours ?? 4} h/dan`
                        : op.employmentType === 'student'
                        ? 'Študent'
                        : op.employmentType === 'external'
                        ? 'Zunanji'
                        : 'Polna zaposlitev'}
                      {op.irregularWorkTime ? ' · neenakomeren' : ''}
                      {op.workTimeControl === 'block'
                        ? ' · blokada'
                        : op.workTimeControl === 'warn'
                        ? ' · opozorilo'
                        : ''}
                      {op.workTimeTrackStartDate ? ` · od ${op.workTimeTrackStartDate}` : ''}
                      {op.noPaidTransport ? ' · brez prevoza' : ''}
                    </span>
                    {op.taxId ? (
                      <span className="font-mono text-[11px]">
                        • {fiscalCountry === 'HR' ? 'OIB' : 'DŠ'}: {op.taxId}
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#825400]">
                        • manjka {preset.operatorTaxLabel.toLowerCase()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOpenOpModal(op)}
                    className="p-1.5 rounded text-[#63635D] hover:text-[#282824] hover:bg-[#DEDFD8]"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {operators.length > 1 && (
                    <button
                      onClick={() => handleDeleteOperator(op.id)}
                      className="p-1.5 rounded text-[#AD3030] hover:bg-[#FDECEC]"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
        </>
        )}

        {/* Kitchen display & Register */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
            <h2 className="text-[17px] font-bold text-[#282824] pb-2 border-b border-[#DEDFD8]">
              Kuhinjski zaslon
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="kds-warn" className="text-[13px] font-medium text-[#282824] block mb-1">
                  Opozorilo po (min)
                </label>
                <input
                  id="kds-warn"
                  type="number"
                  min={1}
                  max={60}
                  value={kdsWarnMinutes}
                  onChange={(e) => {
                    setKdsWarnMinutes(e.target.value);
                    setKdsError('');
                  }}
                  className="h-11 px-3 w-full rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="kds-late" className="text-[13px] font-medium text-[#282824] block mb-1">
                  Zamuda po (min)
                </label>
                <input
                  id="kds-late"
                  type="number"
                  min={2}
                  max={120}
                  value={kdsLateMinutes}
                  onChange={(e) => {
                    setKdsLateMinutes(e.target.value);
                    setKdsError('');
                  }}
                  className="h-11 px-3 w-full rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                />
              </div>
            </div>
            {kdsError && <p className="text-[12px] text-[#AD3030]">{kdsError}</p>}
          </div>

          <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
            <h2 className="text-[17px] font-bold text-[#282824] pb-2 border-b border-[#DEDFD8]">
              Blagajna
            </h2>
            <div className="space-y-2">
              <span className="text-[13px] font-medium text-[#282824] block">Slog kartic</span>
              <div className="grid grid-cols-2 gap-2.5">
                <label className={`h-11 px-3 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${registerTileStyle === 'photo' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="tile-style"
                    checked={registerTileStyle === 'photo'}
                    onChange={() => setRegisterTileStyle('photo')}
                    className="accent-[#3D580B]"
                  />
                  <span>Kartic s fotografijo</span>
                </label>
                <label className={`h-11 px-3 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${registerTileStyle === 'compact' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="tile-style"
                    checked={registerTileStyle === 'compact'}
                    onChange={() => setRegisterTileStyle('compact')}
                    className="accent-[#3D580B]"
                  />
                  <span>Kompaktne kartice</span>
                </label>
              </div>
            </div>

            <div className="space-y-1.5 pt-2 border-t border-[#DEDFD8]">
              <label htmlFor="auto-lock-minutes" className="text-[13px] font-medium text-[#282824] block">
                Samodejno zaklepanje zaslona ob neaktivnosti
              </label>
              <select
                id="auto-lock-minutes"
                value={autoLockMinutes}
                onChange={(e) => setAutoLockMinutes(e.target.value)}
                className="h-11 px-3 w-full max-w-[260px] rounded-[6px] border border-[#DEDFD8] bg-white text-[13px] text-[#282824]"
              >
                <option value="0">Izklopljeno</option>
                <option value="2">Po 2 minutah</option>
                <option value="5">Po 5 minutah</option>
                <option value="10">Po 10 minutah</option>
                <option value="15">Po 15 minutah</option>
                <option value="30">Po 30 minutah</option>
              </select>
              <p className="text-[11px] text-[#63635D]">
                Po poteku časa brez dotika ali tipkanja se blagajna vrne na vnos PIN kode (brez odjave iz oblaka).
              </p>
            </div>

            <div className="space-y-2 pt-2 border-t border-[#DEDFD8]">
              <span className="text-[13px] font-medium text-[#282824] block">
                Širina termo tiskalnika (računi in delovni listki)
              </span>
              <div className="grid grid-cols-2 gap-2.5">
                <label className={`h-11 px-3 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${printerPaperWidth === '80mm' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="printer-width"
                    checked={printerPaperWidth === '80mm'}
                    onChange={() => setPrinterPaperWidth('80mm')}
                    className="accent-[#3D580B]"
                  />
                  <span>80 mm (standardni POS)</span>
                </label>
                <label className={`h-11 px-3 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${printerPaperWidth === '58mm' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="printer-width"
                    checked={printerPaperWidth === '58mm'}
                    onChange={() => setPrinterPaperWidth('58mm')}
                    className="accent-[#3D580B]"
                  />
                  <span>58 mm (kompaktni / mobilni)</span>
                </label>
              </div>

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => setPrinterTestOpen(true)}
                  className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-[#F7F6F3] text-[13px] font-semibold text-[#282824] hover:bg-[#ecebe6] flex items-center gap-1.5"
                >
                  <Printer className="w-4 h-4 text-[#3D580B]" />
                  Test tiskalnika ({printerPaperWidth})
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* 4b. Evidenca delovnega časa (ZEPDSV-A) */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-4">
          <div className="flex items-center gap-2 pb-2 border-b border-[#DEDFD8]">
            <h2 className="text-[17px] font-bold text-[#282824]">
              Evidenca delovnega časa (ZEPDSV-A)
            </h2>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div>
              <span className="text-[13px] font-medium text-[#282824] block mb-1">
                Vodenje odmora
              </span>
              <div className="grid grid-cols-1 gap-2">
                <label className={`min-h-11 px-3 py-2 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${workTimeBreakMode === 'manual' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="wt-break-mode"
                    checked={workTimeBreakMode === 'manual'}
                    onChange={() => setWorkTimeBreakMode('manual')}
                    className="accent-[#3D580B]"
                  />
                  <span>Delavec zabeleži odhod in prihod iz odmora</span>
                </label>
                <label className={`min-h-11 px-3 py-2 rounded-[6px] border flex items-center gap-2 text-[13px] font-semibold cursor-pointer ${workTimeBreakMode === 'ask_on_exit' ? 'bg-[#EDF3E4] border-[#3D580B] text-[#3D580B]' : 'border-[#DEDFD8]'}`}>
                  <input
                    type="radio"
                    name="wt-break-mode"
                    checked={workTimeBreakMode === 'ask_on_exit'}
                    onChange={() => setWorkTimeBreakMode('ask_on_exit')}
                    className="accent-[#3D580B]"
                  />
                  <span>Če ni beležil odmora, ga ob odhodu vpraša, koliko ga je izrabil</span>
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="wt-review-day" className="text-[13px] font-medium text-[#282824] block mb-1">
                Dan v tednu za pregled stanja ur zaposlenega
              </label>
              <select
                id="wt-review-day"
                value={workTimeReviewDay}
                onChange={(e) => setWorkTimeReviewDay(e.target.value)}
                className="h-11 px-3 w-full rounded-[6px] border border-[#DEDFD8] text-[14px] bg-white"
              >
                <option value="0">Vsak dan</option>
                <option value="1">Ponedeljek</option>
                <option value="2">Torek</option>
                <option value="3">Sreda</option>
                <option value="4">Četrtek</option>
                <option value="5">Petek</option>
                <option value="6">Sobota</option>
                <option value="7">Nedelja</option>
              </select>
              <span className="text-[11px] text-[#63635D] block mt-1">
                Drugi dni zaposleni gumba »Moje delo« ne vidijo.
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="wt-max-daily" className="text-[13px] font-medium text-[#282824] block mb-1">
                  Največ ur dnevno (polna zaposlitev)
                </label>
                <input
                  id="wt-max-daily"
                  type="number"
                  min={1}
                  max={24}
                  value={maxDailyHours}
                  onChange={(e) => setMaxDailyHours(e.target.value)}
                  className="h-11 px-3 w-full rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                />
              </div>
              <div>
                <label htmlFor="wt-min-rest" className="text-[13px] font-medium text-[#282824] block mb-1">
                  Najmanj počitka med dnevi (ure)
                </label>
                <input
                  id="wt-min-rest"
                  type="number"
                  min={0}
                  max={24}
                  value={minRestHours}
                  onChange={(e) => setMinRestHours(e.target.value)}
                  className="h-11 px-3 w-full rounded-[6px] border border-[#DEDFD8] text-[14px] tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-col gap-2.5 justify-center">
              <label className="flex items-start gap-2 text-[13px] text-[#282824] cursor-pointer">
                <input
                  type="checkbox"
                  checked={requireClockInForSales}
                  onChange={(e) => setRequireClockInForSales(e.target.checked)}
                  className="mt-0.5 accent-[#3D580B]"
                />
                <span>
                  Za prodajo v blagajni mora imeti registriran prihod na delo
                </span>
              </label>
              <label className="flex items-start gap-2 text-[13px] text-[#282824] cursor-pointer">
                <input
                  type="checkbox"
                  checked={preventClockOutWithOpenOrders}
                  onChange={(e) => setPreventClockOutWithOpenOrders(e.target.checked)}
                  className="mt-0.5 accent-[#3D580B]"
                />
                <span>
                  Prepove odhod z dela, dokler ima zaposleni odprta naročila (brez možnosti »vseeno zaključi«)
                </span>
              </label>
            </div>
          </div>
          <p className="text-[12px] text-[#63635D]">
            Tip zaposlitve, neenakomeren delovni čas in način opozarjanja (brez / opozorilo / prepoved) nastavite pri vsakem operaterju.
          </p>
        </div>

        {/* 5. Backup, CSV Export & Demo Reset */}
        <div className="bg-white rounded-lg border border-[#DEDFD8] p-6 flex flex-col gap-5">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DEDFD8]">
            <div className="flex items-center gap-2">
              <Database className="w-5 h-5 text-[#3D580B]" />
              <h2 className="text-[17px] font-bold text-[#282824]">Podatki</h2>
            </div>
            <span className={`text-[12px] tabular-nums ${storageOverQuota ? 'font-semibold text-[#AD3030]' : 'text-[#63635D]'}`}>
                          Porabljen prostor: {Math.round(storageBytesUsed / 1024).toLocaleString('sl-SI')} KB od približno 5.000 KB
                        </span>
                      </div>
                      {storageOverQuota && (
                        <p className="text-[12px] font-semibold text-[#AD3030]">
                          Prostor presega kvoto 5.000 KB. Preverite, ali so podatki varnostno shranjeni drugje, ali izbrišite nepotrebne vzorčne zapise.
                        </p>
                      )}

          <p className="text-[13px] text-[#63635D]">
            Vsi podatki blagajne se shranjujejo lokalno v tem brskalniku. Brisanje podatkov spletnega mesta ali uporaba drugega brskalnika začne znova.
          </p>

          {/* CSV Exports */}
          <div>
            <span className="text-[13px] font-bold text-[#282824] block mb-2">
              Izvoz zapisov (format CSV)
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => onExportCSV('orders')}
                className="h-[44px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Naročila CSV
              </button>
              <button
                onClick={() => onExportCSV('history')}
                className="h-[44px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Zgodovina naročil (14 dni)
              </button>
              <button
                onClick={() => onExportCSV('payments')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Plačila CSV
              </button>
              <button
                onClick={() => onExportCSV('shifts')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Izmene CSV
              </button>
              <button
                onClick={() => onExportCSV('menu')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Jedilnik CSV
              </button>
              <button
                onClick={() => onExportCSV('customers')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Stranke CSV
              </button>
              <button
                onClick={() => onExportCSV('attendance')}
                className="h-[38px] px-3.5 rounded-md border border-[#3D580B]/40 bg-[#EDF3E4] text-[#3D580B] text-[13px] font-semibold hover:bg-[#E3ECCF] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#3D580B]" />
                Evidenca delovnega časa (ZEPDSV-A) Excel (.xlsx)
              </button>
              <button
                onClick={() => onExportCSV('attendance_events')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Pregled prihodov in odhodov Excel (.xlsx)
              </button>
              <button
                onClick={() => onExportCSV('accounting')}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-medium hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5 text-[#63635D]" />
                Delovni čas za računovodstvo Excel (.xlsx)
              </button>
            </div>
          </div>

          {/* Full JSON Backup & Restore */}
          <div className="pt-4 border-t border-[#DEDFD8] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <span className="font-bold text-[14px] text-[#282824] block">
                Polna varnostna kopija (JSON)
              </span>
              <span className="text-[12px] text-[#63635D]">
                Vključuje blagajno, nastavitve eRačunov, cenike, VKR, opombe natakarjev in ponudbe.
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  const res = downloadFullBackupJSON();
                  onShowToast(
                    `Varnostna kopija prenesena (${res.keyCount} ${pluralRecords(res.keyCount)}).`,
                    'success'
                  );
                }}
                className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5"
              >
                <Download className="w-4 h-4 text-[#3D580B]" />
                Prenesi kopijo (.json)
              </button>
              <label className="h-[38px] px-3.5 rounded-md border border-[#DEDFD8] bg-white text-[13px] font-semibold text-[#282824] hover:bg-[#F7F6F3] flex items-center gap-1.5 cursor-pointer">
                <FileUp className="w-4 h-4 text-[#3D580B]" />
                Obnovi (.json)
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      const raw = await file.text();
                      const res = restoreFullBackupJSON(raw);
                      onShowToast(
                        `Obnovljeno (${res.restoredKeys} ${pluralRecords(res.restoredKeys)}). Osvežujem aplikacijo…`,
                        'success'
                      );
                      window.setTimeout(() => window.location.reload(), 600);
                    } catch (err) {
                      onShowToast(
                        err instanceof Error ? err.message : 'Napaka pri obnovi kopije.',
                        'error'
                      );
                    } finally {
                      e.target.value = '';
                    }
                  }}
                />
              </label>
            </div>
          </div>

          {/* Reset Demo Data */}
          <div className="pt-4 border-t border-[#DEDFD8] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
            <div>
              <span className="font-bold text-[14px] text-[#AD3030] block">
                Ponastavi na začetne demo podatke
              </span>
              <span className="text-[12px] text-[#63635D]">
                Obnovi začetnih 917 jedi, 14 miz, stranke in vzorčno zgodovino.
              </span>
            </div>

            <button
              onClick={() => setIsResetConfirmOpen(true)}
              className="h-[38px] px-4 rounded-md border border-[#AD3030] text-[#AD3030] text-[13px] font-semibold hover:bg-[#FDECEC] transition-colors flex items-center gap-1.5 shrink-0"
            >
              <RotateCcw className="w-4 h-4" />
              Ponastavi demo podatke
            </button>
          </div>
        </div>
      </div>

      {/* Operator Add/Edit Modal */}
      {isOpModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsOpModalOpen(false);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label={editingOp ? 'Uredi operaterja' : 'Nov operater'}
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4 max-h-[90vh] overflow-y-auto my-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#DEDFD8]">
              <h3 className="font-semibold text-[17px] text-[#282824]">
                {editingOp ? 'Uredi operaterja' : 'Nov operater'}
              </h3>
              <button
                onClick={() => setIsOpModalOpen(false)}
                className="text-[#63635D] hover:text-[#282824]"
              >
                ✕
              </button>
            </div>

            <div className="flex flex-col gap-3 text-[13px]">
              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Ime *
                </label>
                <input
                  type="text"
                  value={opName}
                  onChange={(e) => setOpName(e.target.value)}
                  placeholder="npr. Maja Novak"
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                />
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Vloga
                </label>
                <select
                  value={opRole}
                  onChange={(e) => {
                    const nextRole = e.target.value as Operator['role'];
                    setOpRole(nextRole);
                    setOpPermissions({ ...ROLE_DEFAULT_PERMISSIONS[nextRole] });
                  }}
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                >
                  <option value="server">Natakar</option>
                  <option value="cashier">Blagajnik</option>
                  <option value="manager">Vodja</option>
                </select>
              </div>

              <div className="rounded-lg border border-[#DEDFD8] bg-[#F7F6F3] p-3 flex flex-col gap-2">
                <div>
                  <span className="font-medium text-[#282824] block">Pravice operaterja</span>
                  <span className="text-[11px] text-[#63635D]">
                    Brez pravice lahko dejanje odobri vodja s svojo PIN kodo.
                  </span>
                </div>
                {PERMISSION_KEYS.map((key) => (
                  <label
                    key={key}
                    className="flex items-start gap-2 text-[13px] text-[#282824] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={opPermissions[key]}
                      onChange={(e) =>
                        setOpPermissions((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                      className="mt-0.5 accent-[#3D580B]"
                    />
                    <span>
                      {PERMISSION_META[key].label}
                      <span className="block text-[11px] text-[#63635D]">
                        {PERMISSION_META[key].description}
                      </span>
                    </span>
                  </label>
                ))}
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  {preset.operatorTaxLabel}
                </label>
                <input
                  type="text"
                  value={opTaxId}
                  onChange={(e) => setOpTaxId(e.target.value.replace(/[^\dA-Za-z]/g, '').slice(0, 13))}
                  placeholder={preset.operatorTaxPlaceholder}
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] font-mono"
                />
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Tip zaposlitve
                  </label>
                  <select
                    value={opEmploymentType}
                    onChange={(e) => setOpEmploymentType(e.target.value as any)}
                    className="h-[40px] px-2 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                  >
                    <option value="full_time">Polna (8 h)</option>
                    <option value="hours_per_day">X ur dnevno</option>
                    <option value="student">Študent</option>
                    <option value="external">Zunanji sodelavec</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    {opEmploymentType === 'hours_per_day' ? 'Ure dnevno *' : 'Dnevne ure (neobvezno)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    step="0.5"
                    value={opDailyHours}
                    onChange={(e) => setOpDailyHours(e.target.value)}
                    placeholder={opEmploymentType === 'hours_per_day' ? 'npr. 4' : '8'}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <label className="flex items-center gap-2 text-[13px] text-[#282824] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opIrregular}
                    onChange={(e) => setOpIrregular(e.target.checked)}
                    className="accent-[#3D580B]"
                  />
                  <span>Neenakomeren delovni čas (plačan odmor sorazmerno s časom dela)</span>
                </label>
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Kontrola delovnega časa
                </label>
                <select
                  value={opWorkControl}
                  onChange={(e) => setOpWorkControl(e.target.value as any)}
                  className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] bg-white"
                >
                  <option value="none">Brez opozarjanja</option>
                  <option value="warn">Opozori zaposlenega (dovoli naprej)</option>
                  <option value="block">Prepove prihod/račun ob prekoračitvi</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Največ letno izplačanih nadur (max. 230)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={230}
                    value={opMaxAnnualOvertime}
                    onChange={(e) => setOpMaxAnnualOvertime(e.target.value)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px] tabular-nums"
                  />
                </div>
                <div>
                  <label className="font-medium text-[#282824] block mb-1">
                    Začetek vodenja (neobvezno)
                  </label>
                  <input
                    type="date"
                    value={opTrackStart}
                    onChange={(e) => setOpTrackStart(e.target.value)}
                    className="h-[40px] px-3 w-full rounded border border-[#DEDFD8] text-[13px]"
                  />
                </div>
              </div>

              <div>
                <label className="flex items-start gap-2 text-[13px] text-[#282824] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={opNoTransport}
                    onChange={(e) => setOpNoTransport(e.target.checked)}
                    className="mt-0.5 accent-[#3D580B]"
                  />
                  <span>Nima plačanega prevoza na delo (npr. službeni avto tudi za zasebno uporabo)</span>
                </label>
              </div>

              <div>
                <label className="font-medium text-[#282824] block mb-1">
                  Koda PIN operaterja (4 števke) *
                </label>
                <div className="flex gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    value={opPin}
                    onChange={(e) => {
                      setOpPin(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setPinError('');
                    }}
                    placeholder="1234"
                    className="h-[44px] px-3 flex-1 rounded border border-[#DEDFD8] text-[14px] tabular-nums"
                  />
                </div>
                {pinError && <p className="mt-1 text-[12px] text-[#AD3030]">{pinError}</p>}
              </div>
            </div>

            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsOpModalOpen(false)}
                className="h-[40px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Prekliči
              </button>
              <button
                onClick={handleSaveOperator}
                className="h-[40px] px-5 rounded bg-[#3D580B] text-white text-[14px] font-semibold hover:bg-[#314609]"
              >
                Shrani operaterja
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Dialog */}
      {isResetConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setIsResetConfirmOpen(false);
          }}
        >
          <div 
            role="dialog"
            aria-modal="true"
            aria-label="Potrditev ponastavitve demo podatkov"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-md p-6 flex flex-col gap-4"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="flex items-center gap-2 text-[#AD3030]">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-semibold text-[17px] text-[#282824]">
                Potrditev ponastavitve demo podatkov
              </h3>
            </div>
            <p className="text-[13px] text-[#63635D]">
              S tem boste vsa naročila, rezervacije, popuste in zaloge nadomestili z vzorčnimi podatki lokala Bistro Lipa z današnjim datumom. Vaše spremembe bodo izgubljene.
            </p>
            <div className="pt-3 border-t border-[#DEDFD8] flex justify-end gap-2">
              <button
                onClick={() => setIsResetConfirmOpen(false)}
                className="h-[44px] px-4 rounded border border-[#DEDFD8] text-[14px]"
              >
                Obdrži podatke
              </button>
              <button
                onClick={() => {
                  onResetDemoData();
                  setIsResetConfirmOpen(false);
                }}
                className="h-[44px] px-5 rounded bg-[#AD3030] text-white text-[14px] font-semibold hover:bg-[#8f2525]"
              >
                Ponastavi demo podatke
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SOAP / XML Preview Modal */}
      {xmlPreview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50"
          onClick={(e) => {
            if (e.target === e.currentTarget) setXmlPreview(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Predogled SOAP / XML sporočila"
            className="bg-white rounded-lg border border-[#DEDFD8] w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
            style={{ boxShadow: '0 8px 24px rgba(35,30,20,0.14)' }}
          >
            <div className="px-5 py-3.5 border-b border-[#DEDFD8] bg-[#F7F6F3] flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-[16px] text-[#282824]">
                  Predogled SOAP / XML sporočila
                </h3>
                <p className="text-[11px] text-[#63635D]">{xmlPreview.schema}</p>
              </div>
              <button
                onClick={() => setXmlPreview(null)}
                className="text-[#63635D] hover:text-[#282824] text-[18px] p-1"
              >
                ✕
              </button>
            </div>
            <div className="p-4 overflow-auto bg-[#1E1E1B] text-[#E6E5DF] text-[12px] font-mono leading-relaxed">
              <pre className="whitespace-pre-wrap break-all">{xmlPreview.xml}</pre>
            </div>
            <div className="p-3 border-t border-[#DEDFD8] bg-[#F7F6F3] flex justify-end">
              <button
                onClick={() => setXmlPreview(null)}
                className="h-[38px] px-4 rounded-md bg-[#282824] text-white text-[13px] font-medium hover:bg-black"
              >
                Zapri
              </button>
            </div>
          </div>
        </div>
      )}
      <InternalActModal
        isOpen={internalActOpen}
        onClose={() => setInternalActOpen(false)}
        settings={settings}
      />

      <PrinterTestModal
        isOpen={printerTestOpen}
        onClose={() => setPrinterTestOpen(false)}
        settings={settings}
        paperWidth={printerPaperWidth}
      />
    </div>
  );
}
