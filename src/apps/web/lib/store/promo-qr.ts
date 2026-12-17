import QRCode from 'qrcode'

/**
 * Собирает QR-код промокода на сервере и возвращает PNG как data URL (Issue #79).
 *
 * Генерация на сервере избавляет клиент от отдельной библиотеки. QR всегда
 * рисуется чёрным по белому: это максимальный контраст, поэтому картинка
 * читается и в светлой, и в тёмной теме.
 */
export async function generatePromoQrDataUrl(promocode: string): Promise<string> {
    return QRCode.toDataURL(promocode, {
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 256,
        color: { dark: '#000000', light: '#ffffff' },
    })
}
