'use strict';

/* =========================
   APPLICATION UTILITIES
========================= */

const $ = id => document.getElementById(id);

let report = '';

const amount = id => {
    const raw = $(id).value.trim();
    if (raw === '') return null;
    const value = $(id).valueAsNumber;
    return Number.isNaN(value) ? Number.NaN : value;
};

const normalize = text => {
    return text
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
};


/* =========================
   FINANCIAL PROMISE
   VERIFICATION ENGINE
========================= */

function analyze(d) {

    const p = normalize(d.promise);
    const a = normalize(d.actual);

    const findings = [];

    // Detect possible policy conditions.

    const conditional =
        /\b(if|unless|except|subject to|eligible|eligibility|within|provided|only|excluding|non.refundable|not refundable|up to|may|after|before|partial|restrictions?)\b/i
        .test(p) ||
        /(?<!\b(?:no|without|zero)\s+)\bconditions?\b/i.test(p);


    /* Financial verification rules */

    const rules = [

        // Rule 1: Full refund verification

        {
            pattern:
                /\b(?:full refund|100\s*%\s*(?:money.back|refund)|money.back guarantee)\b/i,

            title: 'Refund shortfall',

            known:
                d.paid !== null &&
                d.refund !== null,

            mismatch:
                d.paid !== null &&
                d.refund !== null &&
                d.paid - d.refund > 0.00000001,

            detail: () =>
                `Payment minus refund: ${d.money(d.paid - d.refund)}.`,

            missing:
                'Enter both original payment and refund received.'
        },


        // Rule 2: Cancellation fee verification

        {
            pattern:
                /\b(?:no|zero)\s+cancellation\s+(?:fees?|charges?)\b/i,

            title: 'Cancellation fee',

            known: d.fee !== null,

            mismatch: d.fee > 0,

            detail: () =>
                `Reported cancellation fee: ${d.money(d.fee)}.`,

            missing:
                'Enter the cancellation fee actually charged.'
        },


        // Rule 3: Unexpected fee verification

        {
            pattern:
                /\b(?:no|zero)\s+(?:hidden|extra|additional)\s+(?:fees?|charges?)\b/i,

            title: 'Unexpected fee',

            known: d.extra !== null,

            mismatch: d.extra > 0,

            detail: () =>
                `Reported additional fee: ${d.money(d.extra)}.`,

            missing:
                'Enter the additional fee actually charged.'
        }

    ];


    /* Execute supported verification rules */

    for (const r of rules) {

        const match = p.match(r.pattern);

        if (!match) {
            continue;
        }


        // Detect possible negation.

        const negated =
            /\b(?:not|never|without|no)\s+(?:a\s+)?(?:guaranteed\s+)?$/
            .test(
                p.slice(
                    Math.max(0, match.index - 35),
                    match.index
                )
            );

        const uncertain = conditional || negated;


        // Determine result status.

        let status;

        if (!r.known || uncertain) {

            status = 'Needs review';

        } else if (r.mismatch) {

            status = 'Potential discrepancy';

        } else {

            status = 'No mismatch in entered amounts';

        }


        // Prepare supporting explanation.

        let detail;

        if (!r.known) {

            detail = r.missing;

        } else if (uncertain) {

            detail =
                'Possible conditions or negation detected. ' +
                'Review the complete policy. ' +
                (r.mismatch ? r.detail() : '');

        } else if (r.mismatch) {

            detail = r.detail();

        } else {

            detail =
                'Entered amounts do not indicate a mismatch for this rule.';

        }


        findings.push({

            title: r.title,

            evidence: match[0],

            status: status,

            detail: detail

        });

    }


    /* Detect pending financial outcomes */

    const pending =
        /\b(pending|processing|not yet|awaiting|initiated)\b/
        .test(a);

    if (pending) {

        for (const f of findings) {

            if (f.status === 'Potential discrepancy') {

                f.status = 'Needs review';

                f.detail +=
                    ' The outcome may still be pending.';

            }

        }

    }

    return findings;

}


/* =========================
   SAFE DOM RENDERING
========================= */

function node(tag, text, cls) {

    const element = document.createElement(tag);

    element.textContent = text;

    if (cls) {

        element.className = cls;

    }

    return element;

}


/* =========================
   LOCAL FILE DOWNLOAD
========================= */

function download(name, text) {

    const blob = new Blob(

        [text],

        {
            type: 'text/plain;charset=utf-8'
        }

    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement('a');

    link.href = url;

    link.download = name;

    document.body.append(link);

    link.click();

    link.remove();

    setTimeout(() => {

        URL.revokeObjectURL(url);

    }, 1000);

}


/* =========================
   INVALIDATE OLD REPORT
========================= */

function invalidate() {

    report = '';

    $('draftBox').hidden = true;

    $('download').hidden = true;

    $('output').className = 'empty';

    $('output').textContent =
        'Run verification to see an updated report.';

}

$('check').addEventListener('input', invalidate);


/* =========================
   MAIN FORM SUBMISSION
========================= */

$('check').addEventListener('submit', event => {

    event.preventDefault();


    /* Currency validation */

    const currency = $('currency')
        .value
        .trim()
        .toUpperCase();

    let formatter;

    try {

        if (
            typeof Intl.supportedValuesOf === 'function' &&
            !Intl.supportedValuesOf('currency').includes(currency)
        ) {

            throw new Error('Unsupported currency');

        }

        formatter = new Intl.NumberFormat(

            undefined,

            {
                style: 'currency',
                currency: currency
            }

        );

    } catch {

        $('output').textContent =
            'Enter a supported three-letter currency code.';

        return;

    }


    /* Collect financial information */

    const d = {

        merchant: $('merchant').value.trim(),

        promise: $('promise').value.trim(),

        actual: $('actual').value.trim(),

        paid: amount('paid'),

        refund: amount('refund'),

        fee: amount('fee'),

        extra: amount('extra'),

        money: number => formatter.format(number)

    };


    /* Validate text inputs */

    if (!d.promise || !d.actual) {

        $('output').textContent =
            'Enter both the promise and the actual outcome.';

        return;

    }


    /* Validate financial amounts */

    const amounts = [

        d.paid,

        d.refund,

        d.fee,

        d.extra

    ];

    const invalidAmount = amounts.some(number =>

        number !== null && (

            !Number.isFinite(number) ||

            number < 0 ||

            number > 1e12

        )

    );

    if (invalidAmount) {

        $('output').textContent =
            'Enter valid non-negative amounts up to one trillion.';

        return;

    }


    /* Run verification engine */

    const findings = analyze(d);

    const output = $('output');

    output.replaceChildren();

    output.className = '';


    /* Determine overall result */

    let status;

    if (

        findings.some(f =>
            f.status === 'Potential discrepancy'
        )

    ) {

        status = 'Potential discrepancy found';

    } else if (

        !findings.length ||

        findings.some(f =>
            f.status === 'Needs review'
        )

    ) {

        status = 'Insufficient evidence / needs review';

    } else {

        status = 'No mismatch in supported checks';

    }


    output.append(

        node('div', status, 'status')

    );


    /* Handle unsupported financial promises */

    if (!findings.length) {

        output.append(

            node(
                'p',
                'No supported financial promise pattern was recognized. This does not establish compliance.'
            )

        );

    }


    /* Render individual findings */

    for (const finding of findings) {

        const box = node('div', '', 'finding');

        box.append(

            node(
                'h3',
                finding.title + ' — ' + finding.status
            ),

            node(
                'p',
                finding.detail
            ),

            node(
                'div',
                'Matched wording (normalized): ' +
                finding.evidence,
                'evidence'
            )

        );

        output.append(box);

    }


    /* Provide practical next steps */

    output.append(

        node(

            'p',

            'Next step: preserve the original policy, receipt ' +
            'and correspondence. Ask the business to explain ' +
            'any difference. Fees and refund shortfalls may ' +
            'overlap; they are not added together.',

            'hint'

        )

    );


    /* Generate recovery report */

    report = [

        'PAYLENS — FINANCIAL REVIEW',

        `Business: ${d.merchant || 'Not specified'}`,

        `Status: ${status}`,

        '',

        'Original promise:',

        d.promise,

        '',

        'Reported outcome:',

        d.actual,

        '',

        ...['paid', 'refund', 'fee', 'extra'].map(key =>

            `${key}: ${
                d[key] === null
                    ? 'Unknown'
                    : d.money(d[key])
            }`

        ),

        '',

        ...findings.map(f =>

            `${f.title}: ${f.status}\n` +
            `${f.detail}\n` +
            `Matched wording: ${f.evidence}`

        ),

        '',

        'DRAFT REQUEST TO BUSINESS',

        'Hello, please review the financial commitment ' +
        'and reported outcome above. Please explain any ' +
        'difference, identify applicable policy conditions, ' +
        'and correct any confirmed incorrect charges or ' +
        'refund deductions. Thank you.',

        '',

        'Based on user-provided information only. ' +
        'Not independently verified or legal advice.'

    ].join('\n');


    const draft = [
        `Hello ${d.merchant || 'Team'},`,
        '',
        `Regarding my payment (${d.paid !== null ? d.money(d.paid) : 'amount not specified'}), the agreed terms stated: "${d.promise}".`,
        `However, the outcome was: "${d.actual}".`,
        `Refund received: ${d.refund !== null ? d.money(d.refund) : 'not specified'}, cancellation fee: ${d.fee !== null ? d.money(d.fee) : 'not specified'}, extra fee: ${d.extra !== null ? d.money(d.extra) : 'not specified'}.`,
        '',
        'Please review this discrepancy and share the breakdown or refund adjustment.'
    ].join('\n');

    $('draftText').value = draft;
    $('copyStatus').textContent = '';
    $('draftBox').hidden = false;

    $('download').hidden = false;

});


/* =========================
   EXAMPLE DATA
========================= */

$('example').addEventListener('click', () => {

    const values = {

        merchant: 'Example business',

        promise:
            'Full refund. No cancellation fees.',

        actual:
            'My refund was reduced by a cancellation fee.',

        currency: 'INR',

        paid: '4999',

        refund: '3499',

        fee: '1500',

        extra: ''

    };

    for (const [key, value] of Object.entries(values)) {

        $(key).value = value;

    }

    invalidate();

});


/* =========================
   CLEAR FORM
========================= */

$('check').addEventListener('reset', () => {
    invalidate();
    $('output').innerHTML = 'Your analysis will appear here.<p>Results are based on supplied information, not independent verification.</p>';
});

$('copyDraft').addEventListener('click', async () => {
    const text = $('draftText').value;
    if (!text) return;
    try {
        await navigator.clipboard.writeText(text);
        $('copyStatus').textContent = 'Draft copied.';
    } catch {
        $('draftText').select();
        document.execCommand('copy');
        $('copyStatus').textContent = 'Draft selected—press Ctrl/Cmd+C to copy.';
    }
});


/* =========================
   DOWNLOAD RECOVERY REPORT
========================= */

$('download').addEventListener('click', () => {

    if (report) {

        download(
            'paylens-recovery-report.txt',
            report
        );

    }

});


/* =========================
   USER FEEDBACK
========================= */

$('saveFeedback').addEventListener('click', () => {

    const value = $('feedback').value.trim();

    if (!value) {

        $('feedbackStatus').textContent =
            'Please enter feedback first.';

        return;

    }

    download(
        'paylens-feedback.txt',
        value
    );

    $('feedbackStatus').textContent =
        'Feedback file prepared for download. Nothing was sent.';

});
