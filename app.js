document.addEventListener("DOMContentLoaded", async function () {
    const token = new URLSearchParams(window.location.search).get("t");
    const verifyButton = document.getElementById("verifyButton");
    const errorBox = document.getElementById("errorBox");
    const documentName = document.getElementById("documentName");
    const signerEmail = document.getElementById("signerEmail");
    const otpSection = document.getElementById("otpSection");
    const otpInput = document.getElementById("otpInput");
    const verifyOtpButton = document.getElementById("verifyOtpButton");
    const otpMessage = document.getElementById("otpMessage");
    const verificationSection = document.getElementById("verificationSection");
    const previewSection = document.getElementById("previewSection");
    const previewMessage = document.getElementById("previewMessage");
    const pdfViewer = document.getElementById("pdfViewer");
    const openPdfLink = document.getElementById("openPdfLink");
    const proceedButton = document.getElementById("proceedButton");
    const signingNotice = document.getElementById("signingNotice");

    // Development only: use non-sensitive test PDFs. Never commit live sig values to public GitHub.
    // These URLs must eventually be replaced with protected backend endpoints.
    const LOOKUP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/09/workflows/f7768c76be35444b8d6fc50c9756552c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=qIal2Z5iIRrUbNLCDPDwr48xJosQe1HXJfx9J9QtB3Q";
    const SEND_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/05/workflows/1ee6d6006a2946b2ace4f4a44661ab77/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=nSZcHEzpvRN5BwkGYNcO8NeV3xh0iIRYHoqOiqKLVZM";
    const VERIFY_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/18/workflows/c71d22ca32e84a59b45482a3f09e772c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=N9wkn87Og81fxURbS5SOR2b1jAisyBBbP7D7RYLB1AY";
    const GET_DOCUMENT_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/03/workflows/afafe7c89d7e452c957e2affd9fc2c30/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=JOcK-LdaLriz0XJAwFelesipFE-J1HjSAGlvnjYwUK0";

    let sessionToken = null;
    let sessionExpiry = null;
    let pdfObjectUrl = null;
    window.addEventListener("pagehide", () => { if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl); });

    function showError(message) {
        documentName.textContent = "Signing request unavailable";
        signerEmail.textContent = "Unable to verify request";
        errorBox.textContent = message;
        errorBox.classList.remove("hidden");
        verifyButton.disabled = true;
    }
    async function readError(response, fallback) {
        try { const data = await response.json(); return data.message || fallback; }
        catch { return fallback; }
    }
    async function loadDocument() {
        previewSection.classList.remove("hidden");
        previewMessage.textContent = "Loading PDF...";
        pdfViewer.classList.add("hidden");
        openPdfLink.classList.add("hidden");
        proceedButton.classList.add("hidden");
        if (!sessionToken || (sessionExpiry && Date.now() >= Date.parse(sessionExpiry))) {
            previewMessage.textContent = "Your verification session has expired. Please reload and verify again.";
            return;
        }
        try {
            const response = await fetch(GET_DOCUMENT_API, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, sessionToken }), cache: "no-store"
            });
            if (!response.ok) throw new Error(await readError(response, `Document retrieval failed (HTTP ${response.status}).`));
            const blob = await response.blob();
            // Detect unexpected JSON/error responses and reject non-PDF data.
            const magic = await blob.slice(0, 5).text();
            if (magic !== "%PDF-") throw new Error("The document endpoint did not return a valid PDF. Check Response_Document body and Content-Type.");
            if (pdfObjectUrl) URL.revokeObjectURL(pdfObjectUrl);
            pdfObjectUrl = URL.createObjectURL(new Blob([blob], { type: "application/pdf" }));
            pdfViewer.src = pdfObjectUrl;
            openPdfLink.href = pdfObjectUrl;
            pdfViewer.classList.remove("hidden");
            openPdfLink.classList.remove("hidden");
            previewMessage.textContent = "Please review the document below before signing.";
            proceedButton.classList.remove("hidden");
            proceedButton.disabled = false;
        } catch (error) {
            console.error("Document preview error:", error);
            previewMessage.textContent = `Unable to load PDF: ${error.message}`;
        }
    }
    proceedButton.addEventListener("click", () => {
        signingNotice.classList.remove("hidden");
    });
    verifyOtpButton.addEventListener("click", async () => {
        const otp = otpInput.value.trim();
        if (!/^[0-9]{6}$/.test(otp)) { otpMessage.textContent = "Please enter a valid 6-digit code."; return; }
        verifyOtpButton.disabled = true;
        verifyOtpButton.textContent = "Verifying...";
        otpMessage.textContent = "";
        try {
            const response = await fetch(VERIFY_OTP_API, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token, otp })
            });
            const data = await response.json();
            if (!response.ok || !data.verified) throw new Error(data.message || "Verification failed.");
            
            const returnedToken = Array.isArray(data.sessionToken)
                ? data.sessionToken[0]
                : data.sessionToken;
            
            const returnedExpiry = Array.isArray(data.sessionExpiry)
                ? data.sessionExpiry[0]
                : data.sessionExpiry;
            
            if (
                typeof returnedToken !== "string" ||
                !returnedToken ||
                typeof returnedExpiry !== "string" ||
                !Number.isFinite(Date.parse(returnedExpiry))
            ) {
                throw new Error(
                    "OTP verified, but the session information is invalid."
                );
            }
            
            sessionToken = returnedToken;
            sessionExpiry = returnedExpiry;
            otpMessage.textContent = "Identity verified successfully.";
            otpSection.classList.add("hidden");
            verifyButton.textContent = "Identity Verified";
            verifyButton.disabled = true;
            verificationSection.classList.add("hidden");
            await loadDocument();
        } catch (error) {
            otpMessage.textContent = error.message;
            verifyOtpButton.disabled = false;
            verifyOtpButton.textContent = "Verify Code";
        } finally { otpInput.value = ""; }
    });
    verifyButton.addEventListener("click", async () => {
        verifyButton.disabled = true;
        verifyButton.textContent = "Sending verification code...";
        try {
            const response = await fetch(SEND_OTP_API, {
                method: "POST", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token })
            });
            if (!response.ok) throw new Error(await readError(response, "OTP request failed."));
            verifyButton.textContent = "Verification Code Sent";
            otpSection.classList.remove("hidden");
            otpMessage.textContent = "A verification code has been sent to your registered email address.";
            otpInput.focus();
        } catch (error) {
            console.error("OTP error:", error);
            otpMessage.textContent = "Unable to send verification code. Please try again.";
            otpSection.classList.remove("hidden");
            verifyButton.disabled = false;
            verifyButton.textContent = "Send Verification Code";
        }
    });
    if (!token) { showError("This signing link is invalid or incomplete."); return; }
    documentName.textContent = "Validating signing request...";
    signerEmail.textContent = "Please wait...";
    verifyButton.disabled = true;
    try {
        const response = await fetch(LOOKUP_API, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token })
        });
        if (!response.ok) { showError(await readError(response, "This signing request is invalid or no longer available.")); return; }
        const data = await response.json();
        if (!data.valid) { showError(data.message || "This signing request is invalid."); return; }
        documentName.textContent = data.documentName || "Document";
        signerEmail.textContent = "Identity verification required";
        verifyButton.disabled = false;
        window.signingRequest = { requestId: data.requestId, documentName: data.documentName, expires: data.expires };
        console.log("Signing request validated:", window.signingRequest);
    } catch (error) {
        console.error("Signing request lookup failed:", error);
        showError("We could not validate this signing request. Please try again later.");
    }
});
