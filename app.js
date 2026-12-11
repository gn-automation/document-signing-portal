"use strict";

document.addEventListener("DOMContentLoaded", async () => {
    // ---------------------------------------------------------------------
    // Prototype endpoints. Restore each real sig value locally.
    // Never expose real business documents through public GitHub Pages URLs.
    // ---------------------------------------------------------------------
    const LOOKUP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/09/workflows/f7768c76be35444b8d6fc50c9756552c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=qIal2Z5iIRrUbNLCDPDwr48xJosQe1HXJfx9J9QtB3Q";
    const SEND_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/05/workflows/1ee6d6006a2946b2ace4f4a44661ab77/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=nSZcHEzpvRN5BwkGYNcO8NeV3xh0iIRYHoqOiqKLVZM";
    const VERIFY_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/18/workflows/c71d22ca32e84a59b45482a3f09e772c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=N9wkn87Og81fxURbS5SOR2b1jAisyBBbP7D7RYLB1AY";
    const GET_DOCUMENT_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/03/workflows/afafe7c89d7e452c957e2affd9fc2c30/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=JOcK-LdaLriz0XJAwFelesipFE-J1HjSAGlvnjYwUK0";
    const SUBMIT_SIGNATURE_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/22/workflows/5855f70c628844cea4fa6a428fe4c938/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=9EfUzoja7rZA-QX8DWXNJbF9qiGqWiSGF71JFIfp6VI";

    // Option A placement in PDF points (72 points = 1 inch).
    const SIGNATURE_PLACEMENT = Object.freeze({
        marginLeft: 36,
        marginBottom: 36,
        maxWidth: 252,
        boxHeight: 106,
        signatureHeight: 62
    });

    const params = new URLSearchParams(window.location.search);
    const token = params.get("t");

    const elements = {
        statusIcon: document.getElementById("statusIcon"),
        documentName: document.getElementById("documentName"),
        signerEmail: document.getElementById("signerEmail"),
        verificationSection: document.getElementById("verificationSection"),
        verifyButton: document.getElementById("verifyButton"),
        otpSection: document.getElementById("otpSection"),
        otpInput: document.getElementById("otpInput"),
        verifyOtpButton: document.getElementById("verifyOtpButton"),
        otpMessage: document.getElementById("otpMessage"),
        previewSection: document.getElementById("previewSection"),
        previewMessage: document.getElementById("previewMessage"),
        pdfViewer: document.getElementById("pdfViewer"),
        openPdfLink: document.getElementById("openPdfLink"),
        proceedButton: document.getElementById("proceedButton"),
        signatureSection: document.getElementById("signatureSection"),
        signatureCanvas: document.getElementById("signatureCanvas"),
        clearSignatureButton: document.getElementById("clearSignatureButton"),
        signatureConsent: document.getElementById("signatureConsent"),
        submitSignatureButton: document.getElementById("submitSignatureButton"),
        signatureMessage: document.getElementById("signatureMessage"),
        completedSection: document.getElementById("completedSection"),
        completedMessage: document.getElementById("completedMessage"),
        errorBox: document.getElementById("errorBox")
    };

    const state = {
        request: null,
        sessionToken: "",
        sessionExpiry: "",
        originalPdfBytes: null,
        pdfObjectUrl: "",
        signatureDrawn: false,
        drawing: false,
        pointerId: null,
        resizeTimer: null
    };

    elements.verifyButton.addEventListener("click", sendOtp);
    elements.verifyOtpButton.addEventListener("click", verifyOtp);
    elements.otpInput.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
            event.preventDefault();
            elements.verifyOtpButton.click();
        }
    });
    elements.otpInput.addEventListener("input", () => {
        elements.otpInput.value = elements.otpInput.value.replace(/\D/g, "").slice(0, 6);
    });
    elements.proceedButton.addEventListener("click", showSignaturePad);
    elements.clearSignatureButton.addEventListener("click", clearSignature);
    elements.submitSignatureButton.addEventListener("click", submitSignature);

    setupSignatureCanvas();
    window.addEventListener("resize", () => {
        clearTimeout(state.resizeTimer);
        state.resizeTimer = setTimeout(() => {
            if (!elements.signatureSection.classList.contains("hidden")) {
                resizeSignatureCanvas(true);
            }
        }, 150);
    });
    window.addEventListener("beforeunload", revokePdfObjectUrl);

    if (!token) {
        showFatalError("This signing link is invalid or incomplete.");
        return;
    }

    if (!endpointConfigured(LOOKUP_API)) {
        showFatalError("The signing portal endpoints have not been configured.");
        return;
    }

    await validateSigningRequest();

    async function validateSigningRequest() {
        elements.documentName.textContent = "Validating signing request...";
        elements.signerEmail.textContent = "Please wait...";
        elements.verifyButton.disabled = true;

        try {
            const { response, data } = await postJson(LOOKUP_API, { token });
            if (!response.ok || !data?.valid) {
                throw new Error(data?.message || "This signing request is invalid or no longer available.");
            }

            state.request = {
                requestId: data.requestId,
                documentName: data.documentName || "Document.pdf",
                expires: data.expires
            };

            elements.documentName.textContent = state.request.documentName;
            elements.signerEmail.textContent = "Identity verification required";
            elements.verifyButton.disabled = false;
        } catch (error) {
            console.error("Signing request lookup failed:", error);
            showFatalError(error.message || "We could not validate this signing request. Please try again later.");
        }
    }

    async function sendOtp() {
        if (!endpointConfigured(SEND_OTP_API)) {
            showMessage(elements.otpMessage, "The OTP endpoint is not configured.", true);
            return;
        }

        elements.verifyButton.disabled = true;
        elements.verifyButton.textContent = "Sending verification code...";
        clearMessage(elements.otpMessage);

        try {
            const { response, data } = await postJson(SEND_OTP_API, { token });
            if (!response.ok || data?.success === false) {
                throw new Error(data?.message || "Unable to send the verification code.");
            }

            elements.verifyButton.textContent = "Verification Code Sent";
            elements.otpSection.classList.remove("hidden");
            elements.otpInput.focus();
            showMessage(elements.otpMessage, "A verification code was sent to your registered email address.", false);
        } catch (error) {
            console.error("OTP request failed:", error);
            elements.verifyButton.disabled = false;
            elements.verifyButton.textContent = "Send Verification Code";
            showMessage(elements.otpMessage, error.message || "Unable to send the verification code.", true);
        }
    }

    async function verifyOtp() {
        const otp = elements.otpInput.value.trim();
        if (!/^[0-9]{6}$/.test(otp)) {
            showMessage(elements.otpMessage, "Please enter a valid 6-digit code.", true);
            return;
        }
        if (!endpointConfigured(VERIFY_OTP_API)) {
            showMessage(elements.otpMessage, "The OTP verification endpoint is not configured.", true);
            return;
        }

        elements.verifyOtpButton.disabled = true;
        elements.verifyOtpButton.textContent = "Verifying...";
        clearMessage(elements.otpMessage);

        try {
            const { response, data } = await postJson(VERIFY_OTP_API, { token, otp });
            if (!response.ok || !data?.verified) {
                throw new Error(data?.message || "Verification failed.");
            }

            // The current flow may return a string or a one-item array. Support both.
            const returnedToken = firstScalar(data.sessionToken);
            const returnedExpiry = firstScalar(data.sessionExpiry);

            if (
                typeof returnedToken !== "string" ||
                !returnedToken.trim() ||
                typeof returnedExpiry !== "string" ||
                !Number.isFinite(Date.parse(returnedExpiry))
            ) {
                throw new Error("OTP verified, but the session information is invalid.");
            }

            state.sessionToken = returnedToken.trim();
            state.sessionExpiry = returnedExpiry;

            showMessage(elements.otpMessage, "Identity verified successfully.", false);
            elements.verifyButton.textContent = "Identity Verified";
            elements.verifyButton.disabled = true;
            elements.verificationSection.classList.add("hidden");
            elements.otpInput.value = "";

            try {
                await loadDocument();
            } catch (documentError) {
                console.error("Document retrieval failed after verification:", documentError);
                elements.previewSection.classList.remove("hidden");
                showMessage(
                    elements.previewMessage,
                    documentError.message || "Identity was verified, but the document could not be loaded.",
                    true
                );
            }
        } catch (error) {
            console.error("OTP verification failed:", error);
            elements.verifyOtpButton.disabled = false;
            elements.verifyOtpButton.textContent = "Verify Code";
            showMessage(elements.otpMessage, error.message || "Verification failed.", true);
        }
    }

    async function loadDocument() {
        if (!endpointConfigured(GET_DOCUMENT_API)) {
            throw new Error("The document retrieval endpoint is not configured.");
        }
        ensureSessionIsUsable();

        elements.previewSection.classList.remove("hidden");
        elements.previewMessage.textContent = "Loading PDF...";
        elements.previewMessage.classList.remove("error", "success");
        elements.pdfViewer.classList.add("hidden");
        elements.openPdfLink.classList.add("hidden");
        elements.proceedButton.classList.add("hidden");

        try {
            const response = await fetch(GET_DOCUMENT_API, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                cache: "no-store",
                body: JSON.stringify({ token, sessionToken: state.sessionToken })
            });

            if (!response.ok) {
                throw new Error(await readErrorMessage(response, "Unable to retrieve the document."));
            }

            const bytes = new Uint8Array(await response.arrayBuffer());
            if (bytes.length < 5 || new TextDecoder("ascii").decode(bytes.slice(0, 5)) !== "%PDF-") {
                throw new Error("The document service did not return a valid PDF.");
            }

            state.originalPdfBytes = bytes;
            revokePdfObjectUrl();
            state.pdfObjectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));

            elements.pdfViewer.src = state.pdfObjectUrl;
            elements.pdfViewer.classList.remove("hidden");
            elements.openPdfLink.href = state.pdfObjectUrl;
            elements.openPdfLink.classList.remove("hidden");
            elements.proceedButton.classList.remove("hidden");
            elements.previewMessage.textContent = "Review the complete document before signing.";
            elements.previewMessage.classList.add("success");
            elements.previewSection.scrollIntoView({ behavior: "smooth", block: "start" });
        } catch (error) {
            console.error("Document retrieval failed:", error);
            showMessage(elements.previewMessage, error.message || "Unable to retrieve the document.", true);
            throw error;
        }
    }

    function showSignaturePad() {
        try {
            ensureSessionIsUsable();
            if (!state.originalPdfBytes) {
                throw new Error("The document must finish loading before it can be signed.");
            }

            elements.signatureSection.classList.remove("hidden");
            elements.proceedButton.disabled = true;
            elements.proceedButton.textContent = "Ready for Signature";
            requestAnimationFrame(() => {
                resizeSignatureCanvas(false);
                elements.signatureSection.scrollIntoView({ behavior: "smooth", block: "start" });
            });
        } catch (error) {
            showMessage(elements.previewMessage, error.message, true);
        }
    }

    async function submitSignature() {
        clearMessage(elements.signatureMessage);

        if (!state.signatureDrawn) {
            showMessage(elements.signatureMessage, "Please draw your signature before submitting.", true);
            return;
        }
        if (!elements.signatureConsent.checked) {
            showMessage(elements.signatureMessage, "You must confirm the electronic-signature statement.", true);
            return;
        }
        if (!endpointConfigured(SUBMIT_SIGNATURE_API)) {
            showMessage(elements.signatureMessage, "DS-Submit Signature is not configured in app.js.", true);
            return;
        }

        elements.submitSignatureButton.disabled = true;
        elements.clearSignatureButton.disabled = true;
        elements.submitSignatureButton.textContent = "Signing document...";

        try {
            ensureSessionIsUsable();
            const signedPdfBytes = await buildSignedPdf();
            elements.submitSignatureButton.textContent = "Submitting signed document...";

            const payload = {
                token,
                sessionToken: state.sessionToken,
                signedPdfBase64: uint8ArrayToBase64(signedPdfBytes),
                consentAccepted: true,
                clientSignedAt: new Date().toISOString(),
                clientTimeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || "Unknown"
            };

            const { response, data } = await postJson(SUBMIT_SIGNATURE_API, payload);
            if (!response.ok || data?.success !== true) {
                throw new Error(data?.message || "The signed document could not be submitted.");
            }

            completeSigning(data);
        } catch (error) {
            console.error("Signature submission failed:", error);
            elements.submitSignatureButton.disabled = false;
            elements.clearSignatureButton.disabled = false;
            elements.submitSignatureButton.textContent = "Sign and Submit";
            showMessage(elements.signatureMessage, error.message || "The signed document could not be submitted.", true);
        }
    }

    async function buildSignedPdf() {
        if (!window.PDFLib?.PDFDocument) {
            throw new Error("The PDF signing library did not load.");
        }
        if (!state.originalPdfBytes) {
            throw new Error("The original PDF is not available.");
        }

        const { PDFDocument, StandardFonts, rgb } = window.PDFLib;
        let pdfDocument;
        try {
            pdfDocument = await PDFDocument.load(state.originalPdfBytes.slice(), {
                ignoreEncryption: false,
                updateMetadata: true
            });
        } catch {
            throw new Error("This PDF is encrypted or unsupported and cannot be signed in the browser.");
        }

        const pages = pdfDocument.getPages();
        if (!pages.length) {
            throw new Error("The PDF has no pages.");
        }

        const page = pages[pages.length - 1];
        const { width, height } = page.getSize();
        const marginLeft = Math.min(SIGNATURE_PLACEMENT.marginLeft, Math.max(12, width * 0.05));
        const marginBottom = Math.min(SIGNATURE_PLACEMENT.marginBottom, Math.max(12, height * 0.03));
        const boxWidth = Math.max(150, Math.min(SIGNATURE_PLACEMENT.maxWidth, width - (marginLeft * 2)));
        const boxHeight = Math.min(SIGNATURE_PLACEMENT.boxHeight, Math.max(80, height * 0.16));

        const signaturePng = await pdfDocument.embedPng(elements.signatureCanvas.toDataURL("image/png"));
        const signatureSize = signaturePng.scaleToFit(boxWidth - 20, SIGNATURE_PLACEMENT.signatureHeight);
        const font = await pdfDocument.embedFont(StandardFonts.Helvetica);
        const signedAt = new Date().toISOString();
        const requestId = asciiText(String(state.request?.requestId || ""), 40);
        const auditText = asciiText(`Electronically signed ${signedAt}${requestId ? ` | Request ${requestId}` : ""}`, 120);

        page.drawRectangle({
            x: marginLeft,
            y: marginBottom,
            width: boxWidth,
            height: boxHeight,
            color: rgb(1, 1, 1),
            borderColor: rgb(0.35, 0.35, 0.35),
            borderWidth: 1
        });

        page.drawText("Electronic signature", {
            x: marginLeft + 10,
            y: marginBottom + boxHeight - 15,
            size: 8,
            font,
            color: rgb(0.25, 0.25, 0.25)
        });

        page.drawImage(signaturePng, {
            x: marginLeft + ((boxWidth - signatureSize.width) / 2),
            y: marginBottom + 24,
            width: signatureSize.width,
            height: signatureSize.height
        });

        page.drawText(auditText, {
            x: marginLeft + 10,
            y: marginBottom + 8,
            size: 6.5,
            font,
            color: rgb(0.3, 0.3, 0.3),
            maxWidth: boxWidth - 20
        });

        pdfDocument.setModificationDate(new Date());
        return pdfDocument.save({ useObjectStreams: false });
    }

    function completeSigning(data) {
        state.sessionToken = "";
        state.sessionExpiry = "";
        state.originalPdfBytes = null;
        revokePdfObjectUrl();

        elements.previewSection.classList.add("hidden");
        elements.signatureSection.classList.add("hidden");
        elements.completedSection.classList.remove("hidden");
        elements.statusIcon.textContent = "✓";
        elements.statusIcon.style.background = "#dff6dd";
        elements.statusIcon.style.color = "#107c10";
        elements.completedMessage.textContent = data.message || "Your signed document has been submitted.";

        history.replaceState({}, document.title, window.location.pathname);
        elements.completedSection.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    function setupSignatureCanvas() {
        const canvas = elements.signatureCanvas;
        canvas.tabIndex = 0;
        canvas.addEventListener("pointerdown", startDrawing);
        canvas.addEventListener("pointermove", drawSignature);
        canvas.addEventListener("pointerup", stopDrawing);
        canvas.addEventListener("pointercancel", stopDrawing);
        canvas.addEventListener("pointerleave", (event) => {
            if (state.drawing && event.pointerType === "mouse") {
                stopDrawing(event);
            }
        });
    }

    function startDrawing(event) {
        if (event.pointerType === "mouse" && event.button !== 0) {
            return;
        }
        event.preventDefault();
        const canvas = elements.signatureCanvas;
        const context = canvas.getContext("2d");
        const point = canvasPoint(event);

        state.drawing = true;
        state.pointerId = event.pointerId;
        state.signatureDrawn = true;
        canvas.setPointerCapture?.(event.pointerId);

        context.strokeStyle = "#111111";
        context.lineWidth = Math.max(2, window.devicePixelRatio || 1);
        context.lineCap = "round";
        context.lineJoin = "round";
        context.beginPath();
        context.moveTo(point.x, point.y);
        context.lineTo(point.x + 0.01, point.y + 0.01);
        context.stroke();
    }

    function drawSignature(event) {
        if (!state.drawing || event.pointerId !== state.pointerId) {
            return;
        }
        event.preventDefault();
        const context = elements.signatureCanvas.getContext("2d");
        const point = canvasPoint(event);
        context.lineTo(point.x, point.y);
        context.stroke();
    }

    function stopDrawing(event) {
        if (!state.drawing || (event.pointerId !== undefined && event.pointerId !== state.pointerId)) {
            return;
        }
        const canvas = elements.signatureCanvas;
        canvas.getContext("2d").closePath();
        if (state.pointerId !== null && canvas.hasPointerCapture?.(state.pointerId)) {
            canvas.releasePointerCapture(state.pointerId);
        }
        state.drawing = false;
        state.pointerId = null;
    }

    function clearSignature() {
        state.signatureDrawn = false;
        elements.signatureConsent.checked = false;
        clearMessage(elements.signatureMessage);
        resizeSignatureCanvas(false);
    }

    function resizeSignatureCanvas(preserve) {
        const canvas = elements.signatureCanvas;
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) {
            return;
        }

        let snapshot = null;
        if (preserve && canvas.width && canvas.height && state.signatureDrawn) {
            snapshot = document.createElement("canvas");
            snapshot.width = canvas.width;
            snapshot.height = canvas.height;
            snapshot.getContext("2d").drawImage(canvas, 0, 0);
        }

        const ratio = Math.max(1, window.devicePixelRatio || 1);
        canvas.width = Math.round(rect.width * ratio);
        canvas.height = Math.round(rect.height * ratio);
        const context = canvas.getContext("2d");
        context.fillStyle = "#ffffff";
        context.fillRect(0, 0, canvas.width, canvas.height);

        if (snapshot) {
            context.drawImage(snapshot, 0, 0, canvas.width, canvas.height);
        }
    }

    function canvasPoint(event) {
        const canvas = elements.signatureCanvas;
        const rect = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - rect.left) * (canvas.width / rect.width),
            y: (event.clientY - rect.top) * (canvas.height / rect.height)
        };
    }

    function ensureSessionIsUsable() {
        if (!state.sessionToken || !Number.isFinite(Date.parse(state.sessionExpiry))) {
            throw new Error("Your signing session is invalid. Please verify your identity again.");
        }
        if (Date.parse(state.sessionExpiry) <= Date.now()) {
            throw new Error("Your signing session has expired. Reload the page and verify your identity again.");
        }
    }

    function showFatalError(message) {
        elements.documentName.textContent = "Signing request unavailable";
        elements.signerEmail.textContent = "Unable to verify request";
        elements.errorBox.textContent = message;
        elements.errorBox.classList.remove("hidden");
        elements.verificationSection.classList.add("hidden");
        elements.previewSection.classList.add("hidden");
        elements.signatureSection.classList.add("hidden");
    }

    function showMessage(element, message, isError) {
        element.textContent = message;
        element.classList.toggle("error", Boolean(isError));
        element.classList.toggle("success", !isError);
    }

    function clearMessage(element) {
        element.textContent = "";
        element.classList.remove("error", "success");
    }

    function firstScalar(value) {
        if (Array.isArray(value)) {
            return value[0];
        }
        if (typeof value === "string") {
            const trimmed = value.trim();
            if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
                try {
                    const parsed = JSON.parse(trimmed);
                    return Array.isArray(parsed) ? parsed[0] : value;
                } catch {
                    return value;
                }
            }
        }
        return value;
    }

    async function postJson(url, body) {
        const response = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            cache: "no-store",
            body: JSON.stringify(body)
        });

        let data = null;
        const text = await response.text();
        if (text) {
            try {
                data = JSON.parse(text);
            } catch {
                data = { message: text };
            }
        }
        return { response, data };
    }

    async function readErrorMessage(response, fallback) {
        try {
            const text = await response.text();
            if (!text) {
                return fallback;
            }
            try {
                return JSON.parse(text).message || fallback;
            } catch {
                return text.slice(0, 300);
            }
        } catch {
            return fallback;
        }
    }

    function endpointConfigured(url) {
        return Boolean(
            url &&
            !url.includes("REPLACE_LOCALLY") &&
            !url.includes("PASTE_DS_") &&
            !url.endsWith("sig=")
        );
    }

    function uint8ArrayToBase64(bytes) {
        const chunkSize = 0x8000;
        let binary = "";
        for (let offset = 0; offset < bytes.length; offset += chunkSize) {
            const chunk = bytes.subarray(offset, Math.min(offset + chunkSize, bytes.length));
            binary += String.fromCharCode(...chunk);
        }
        return btoa(binary);
    }

    function asciiText(value, maxLength) {
        return value.replace(/[^\x20-\x7E]/g, "?").slice(0, maxLength);
    }

    function revokePdfObjectUrl() {
        if (state.pdfObjectUrl) {
            URL.revokeObjectURL(state.pdfObjectUrl);
            state.pdfObjectUrl = "";
        }
    }
});
