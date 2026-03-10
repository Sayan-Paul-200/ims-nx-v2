import html2canvas from 'html2canvas';

/**
 * Captures an HTML element as a base64 image string.
 * @param elementId The ID of the HTML element to capture.
 * @returns A promise that resolves to the base64 image string, or null if element not found.
 */
export const captureChart = async (elementId: string): Promise<string | null> => {
    const element = document.getElementById(elementId);
    if (!element) {
        return null;
    }

    try {
        // Wait for a brief moment to ensure rendering is complete if needed
        // await new Promise(resolve => setTimeout(resolve, 100));

        const canvas = await html2canvas(element, {
            scale: 2, // Higher scale for better quality
            useCORS: true, // Enable CORS for images
            logging: false,
            backgroundColor: '#ffffff', // Ensure white background
        });

        return canvas.toDataURL('image/png');
    } catch {
        return null;
    }
};
