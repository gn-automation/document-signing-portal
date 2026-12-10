document.addEventListener("DOMContentLoaded", async function () {

    const params = new URLSearchParams(window.location.search);
    const token = params.get("t");

    const verifyButton =
        document.getElementById("verifyButton");

    const errorBox =
        document.getElementById("errorBox");

    const documentName =
        document.getElementById("documentName");

    const signerEmail =
        document.getElementById("signerEmail");

    const otpSection = 
        document.getElementById("otpSection");
    
    const otpInput = 
        document.getElementById("otpInput");
    
    const verifyOtpButton = 
        document.getElementById("verifyOtpButton");
    
    const otpMessage = 
        document.getElementById("otpMessage");

    verifyOtpButton.addEventListener("click", async function () {

    const otp = otpInput.value.trim();

    if (!/^[0-9]{6}$/.test(otp)) {
        otpMessage.textContent = "Please enter a valid 6-digit code.";
        return;
    }

    verifyOtpButton.disabled = true;
    verifyOtpButton.textContent = "Verifying...";
    otpMessage.textContent = "";

    try {

        const response = await fetch(VERIFY_OTP_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                token: token,
                otp: otp
            })
        });

        const data = await response.json();

        if (!response.ok || !data.verified) {
            throw new Error(
                data.message || "Verification failed."
            );
        }

        otpMessage.textContent =
            "Identity verified successfully.";

        otpSection.classList.add("hidden");

        verifyButton.textContent = "Identity Verified";
        verifyButton.disabled = true;

        // Next stage: document preview and signing.
        // Server-side signing authorization is still required.

    } catch (error) {

        otpMessage.textContent = error.message;

        verifyOtpButton.disabled = false;
        verifyOtpButton.textContent = "Verify Code";

    } finally {
        otpInput.value = "";
    }

});

    // --------------------------------------------------
    // Power Automate lookup endpoint
    // --------------------------------------------------

    const LOOKUP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/09/workflows/f7768c76be35444b8d6fc50c9756552c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=qIal2Z5iIRrUbNLCDPDwr48xJosQe1HXJfx9J9QtB3Q";


    // --------------------------------------------------
    // No token supplied
    // --------------------------------------------------

    // --------------------------------------------------
    // Power Send OTP endpoint
    // --------------------------------------------------
    
    const SEND_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/05/workflows/1ee6d6006a2946b2ace4f4a44661ab77/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=nSZcHEzpvRN5BwkGYNcO8NeV3xh0iIRYHoqOiqKLVZM";

    const VERIFY_OTP_API = "https://default2aff9a6f941d427ebc3e6b8404db8d.2d.environment.api.powerplatform.com:443/powerautomate/automations/direct/cu/18/workflows/c71d22ca32e84a59b45482a3f09e772c/triggers/manual/paths/invoke?api-version=1&sp=%2Ftriggers%2Fmanual%2Frun&sv=1.0&sig=N9wkn87Og81fxURbS5SOR2b1jAisyBBbP7D7RYLB1AY";
    
    if (!token) {

        showError(
            "This signing link is invalid or incomplete."
        );

        return;
    }


    // --------------------------------------------------
    // Initial loading state
    // --------------------------------------------------

    documentName.textContent =
        "Validating signing request...";

    signerEmail.textContent =
        "Please wait...";

    verifyButton.disabled = true;


    // --------------------------------------------------
    // Validate token
    // --------------------------------------------------

    try {

        const response = await fetch(
            LOOKUP_API,
            {
                method: "POST",

                headers: {
                    "Content-Type": "application/json"
                },

                body: JSON.stringify({
                    token: token
                })
            }
        );


        // ----------------------------------------------
        // Invalid / expired request
        // ----------------------------------------------

        if (!response.ok) {

            let message =
                "This signing request is invalid or no longer available.";

            try {

                const errorData =
                    await response.json();

                if (errorData.message) {
                    message = errorData.message;
                }

            } catch {
                // Keep default message
            }


            showError(message);

            return;
        }


        // ----------------------------------------------
        // Parse successful response
        // ----------------------------------------------

        const data =
            await response.json();


        if (!data.valid) {

            showError(
                data.message ||
                "This signing request is invalid."
            );

            return;
        }


        // ----------------------------------------------
        // Populate real document information
        // ----------------------------------------------

        documentName.textContent =
            data.documentName ||
            "Document";

        signerEmail.textContent =
            "Identity verification required";


        // ----------------------------------------------
        // Enable verification
        // ----------------------------------------------

        verifyButton.disabled = false;


        // ----------------------------------------------
        // Store safe request information in memory
        // ----------------------------------------------

        window.signingRequest = {
            requestId: data.requestId,
            documentName: data.documentName,
            expires: data.expires
        };


        console.log(
            "Signing request validated:",
            window.signingRequest
        );

    }

    catch (error) {

        console.error(
            "Signing request lookup failed:",
            error
        );


        showError(
            "We could not validate this signing request. Please try again later."
        );

        return;
    }


    // --------------------------------------------------
    // Verification button
    // --------------------------------------------------

verifyButton.addEventListener("click", async function () {

    verifyButton.disabled = true;
    verifyButton.textContent = "Sending verification code...";

    try {

        const response = await fetch(SEND_OTP_API, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                token: token
            })
        });

        if (!response.ok) {
            throw new Error("OTP request failed");
        }

        verifyButton.textContent = "Verification Code Sent";

        otpSection.classList.remove("hidden");
        otpInput.focus();

        alert(
            "A verification code has been sent to your registered email address."
        );

    } catch (error) {

        console.error("OTP error:", error);

        alert(
            "Unable to send verification code. Please try again."
        );

        verifyButton.disabled = false;
        verifyButton.textContent = "Send Verification Code";
    }

});

    // --------------------------------------------------
    // Error helper
    // --------------------------------------------------

    function showError(message) {

        documentName.textContent =
            "Signing request unavailable";

        signerEmail.textContent =
            "Unable to verify request";

        errorBox.textContent =
            message;

        errorBox.classList.remove("hidden");

        verifyButton.disabled = true;
    }

});
