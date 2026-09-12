import Setting from '@joplin/lib/models/Setting';
import { cleanTableInlineStyles, processImagesInPastedHtml, processPastedHtml } from './resourceHandling';
import markupLanguageUtils from '@joplin/lib/markupLanguageUtils';
import HtmlToMd, { ParseOptions } from '@joplin/lib/HtmlToMd';
import { HtmlToMarkdownHandler, MarkupToHtmlHandler } from './types';
import { setupDatabaseAndSynchronizer, switchClient } from '@joplin/lib/testing/test-utils';

const createTestMarkupConverters = () => {
	const markupToHtml: MarkupToHtmlHandler = async (markupLanguage, markup, options) => {
		const conv = markupLanguageUtils.newMarkupToHtml({}, {
			resourceBaseUrl: `file://${Setting.value('resourceDir')}/`,
			customCss: '',
		});
		return conv.render(markupLanguage, markup, {}, options);
	};

	const htmlToMd: HtmlToMarkdownHandler = async (_markupLanguage, html, _originalCss, parseOptions) => {
		const conv = new HtmlToMd();
		return conv.parse(html, parseOptions ?? {});
	};

	return { markupToHtml, htmlToMd };
};

describe('resourceHandling', () => {
	it('should sanitize pasted HTML', async () => {
		Setting.setConstant('resourceDir', '/home/.config/joplin/resources');

		const testCases = [
			['Test: <style onload="evil()"></style>', 'Test: <style></style>'],
			['<a href="javascript: alert()">test</a>', '<a href="#">test</a>'],
			['<a href="file:///home/.config/joplin/resources/test.pdf">test</a>', '<a href="file:///home/.config/joplin/resources/test.pdf">test</a>'],
			['<a href="file:///etc/passwd">evil.pdf</a>', '<a href="#">evil.pdf</a>'],
			['<script >evil()</script>', ''],
			['<script>evil()</script>', ''],
			[
				'<img onload="document.body.innerHTML = evil;" src="data:image/svg+xml;base64,=="/>',
				'<img src="data:image/svg+xml;base64,=="/>',
			],
		];

		for (const [html, expected] of testCases) {
			expect(await processPastedHtml(html, null, null)).toBe(expected);
		}
	});

	it('should clean up pasted HTML', async () => {
		const { markupToHtml, htmlToMd } = createTestMarkupConverters();

		const testCases = [
			['<p style="background-color: red">Hello</p><p style="display: hidden;">World</p>', '<p>Hello</p>\n<p>World</p>\n'],
			['', ''],
		];

		for (const [html, expected] of testCases) {
			expect(await processPastedHtml(html, htmlToMd, markupToHtml)).toBe(expected);
		}
	});

	it('should not keep pasted tables as HTML when they carry web/Word inline styles', async () => {
		// Web/Word pasted tables always set padding/border inline styles on th/td.
		// These must not be detected as custom formatting, otherwise the whole
		// table is kept as an HTML block instead of a Markdown table.
		const { markupToHtml, htmlToMd } = createTestMarkupConverters();

		const styledCell = 'padding: 10px 16px; border-bottom: 1px solid rgba(0,0,0,0.42); font-family: Roboto; color: rgba(0,0,0,0.87); text-align: left';
		const html = '<table style="border-collapse: collapse; width: 750px;">' +
			`<tr><th style="${styledCell}">列1</th><th style="${styledCell}">列2</th></tr>` +
			`<tr><td style="${styledCell}">a</td><td style="${styledCell}">b</td></tr>` +
			'</table>';

		const result = await processPastedHtml(html, htmlToMd, markupToHtml);

		expect(result).toContain('<table');
		expect(result).not.toContain('padding:');
		expect(result).not.toContain('border-bottom:');
	});

	it('should disable preserveTableStyles when converting pasted HTML to Markdown', async () => {
		let receivedOptions: ParseOptions | null = null;
		const htmlToMd: HtmlToMarkdownHandler = async (_markupLanguage, _html, _originalCss, parseOptions) => {
			receivedOptions = parseOptions;
			return await new HtmlToMd().parse(_html, parseOptions ?? {});
		};
		const { markupToHtml } = createTestMarkupConverters();

		await processPastedHtml('<p>test</p>', htmlToMd, markupToHtml);

		expect(receivedOptions).not.toBeNull();
		expect(receivedOptions.preserveTableStyles).toBe(false);
	});

	it('should strip useless inline styles from tables but keep layout styles', () => {
		const html = '<table style="border-collapse: collapse; min-width: 500px;">' +
			'<tr><td style="font-family: Roboto; color: red; border: 1px solid black; padding: 10px; text-align: center" class="">a</td></tr>' +
			'</table>';

		const result = cleanTableInlineStyles(html);

		expect(result).not.toContain('font-family');
		expect(result).not.toContain('color');
		expect(result).not.toContain('min-width');
		expect(result).not.toContain('class');
		expect(result).toContain('border:');
		expect(result).toContain('padding:');
		expect(result).toContain('text-align');
		expect(result).toContain('border-collapse');
	});

	it('should keep pasted tables as HTML with layout styles when formatting is requested', async () => {
		const { markupToHtml, htmlToMd } = createTestMarkupConverters();

		const styledCell = 'font-family: Roboto; color: rgba(0,0,0,0.87); border: 1px solid black; padding: 10px 16px; text-align: center';
		const html = '<table style="border-collapse: collapse; min-width: 500px;">' +
			`<tr><th style="${styledCell}">列1</th><th style="${styledCell}">列2</th></tr>` +
			`<tr><td style="${styledCell}">a</td><td style="${styledCell}">b</td></tr>` +
			'</table>';

		const result = await processPastedHtml(html, htmlToMd, markupToHtml, {
			preserveTableStyles: true,
			cleanUselessTableStyles: true,
		});

		// The table is kept as an HTML block (Markdown tables cannot express these styles)
		expect(result).toContain('joplin-table-wrapper');
		// Useless web/Word noise is stripped
		expect(result).not.toContain('font-family');
		expect(result).not.toContain('color:');
		expect(result).not.toContain('min-width');
		// Layout styles are preserved
		expect(result).toContain('border:');
		expect(result).toContain('padding:');
		expect(result).toContain('text-align');
	});

	it('should preserve images pasted from the resource directory', async () => {
		const { markupToHtml, htmlToMd } = createTestMarkupConverters();

		// All images in the resource directory should be preserved.
		const html = `<img src="file://${encodeURI(Setting.value('resourceDir'))}/resource.png" alt="test"/>`;
		expect(await processPastedHtml(html, htmlToMd, markupToHtml)).toBe(html);
	});

	it('should normalize HTML-encoded newlines in image alt attributes', async () => {
		// Word encodes newlines in alt text as &#10; HTML entities. These must be
		// normalized to spaces before Turndown processes the HTML, otherwise
		// node.outerHTML (returned verbatim for images with width/height) embeds
		// literal newlines that break Markdown raw HTML block parsing.
		const resourceSrc = `file://${encodeURI(Setting.value('resourceDir'))}/resource.png`;
		const testCases: [string, string][] = [
			// HTML entity newlines (Word clipboard format: &#10; = LF)
			[
				`<img src="${resourceSrc}" alt="A screenshot&#10;&#10;AI-generated content."/>`,
				`<img src="${resourceSrc}" alt="A screenshot AI-generated content."/>`,
			],
			// Literal newlines in the raw HTML attribute value
			[
				`<img src="${resourceSrc}" alt="hello\nworld"/>`,
				`<img src="${resourceSrc}" alt="hello world"/>`,
			],
		];

		for (const [html, expected] of testCases) {
			expect(await processPastedHtml(html, null, null)).toBe(expected);
		}
	});

	it('should render Word-pasted images with newlines in alt as img elements, not broken text', async () => {
		// When Word pastes an image with width/height attributes and &#10; in the alt,
		// Turndown returns node.outerHTML verbatim (preserveImageTagsWithSize=true).
		// Without normalization, literal newlines inside the Markdown raw HTML block
		// would terminate the block early, causing the <img> to render as plain text.
		const { markupToHtml, htmlToMd } = createTestMarkupConverters();
		const resourceSrc = `file://${encodeURI(Setting.value('resourceDir'))}/resource.png`;

		const testCases = [
			// Word-style: width/height present, alt has &#10; entities
			`<img width="625" height="284" src="${resourceSrc}" alt="A screenshot&#10;&#10;AI-generated content."/>`,
			// Multiple consecutive newline entities collapsed to single space
			`<img width="100" height="100" src="${resourceSrc}" alt="line1&#10;&#13;&#10;line2"/>`,
		];

		for (const html of testCases) {
			const result = await processPastedHtml(html, htmlToMd, markupToHtml);
			// The image must be rendered as an <img> element, not as escaped/broken text
			expect(result).toContain('<img');
			// The alt text after normalization must not contain literal newlines
			expect(result).not.toMatch(/alt="[^"]*\n/);
		}
	});

	// Regression test: base64 branch was hardcoding file:// and ignoring useInternalUrls
	// 1x1 transparent PNG — smallest valid base64-encoded image for testing
	const minimalPng = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

	test.each([
		{ useInternalUrls: true, expectMatch: /src=":\/[a-f0-9]+"/, expectAbsent: 'file://' },
		{ useInternalUrls: false, expectMatch: /src="file:\/\//, expectAbsent: 'data:' },
	])('should convert base64 image using resourceUrl (useInternalUrls=$useInternalUrls)', async ({ useInternalUrls, expectMatch, expectAbsent }) => {
		await setupDatabaseAndSynchronizer(1);
		await switchClient(1);
		const html = `<img src="data:image/png;base64,${minimalPng}"/>`;
		const result = await processImagesInPastedHtml(html, { useInternalUrls });
		expect(result).toMatch(expectMatch);
		expect(result).not.toContain(expectAbsent);
		expect(result).not.toContain('data:');
	});
});
