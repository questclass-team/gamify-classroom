using System.Globalization;
using System.Text;

namespace QuestClass.Core.Common.Csv
{
    /// <summary>
    /// Writes a CSV file the way every QuestClass export is written (the game's exports too), so it opens the same way
    /// in Excel and LibreOffice with Polish letters: UTF-8 with a BOM, ";" between cells, CRLF after each row, a cell
    /// with ";", a quote or a line break in quotes (quotes doubled).
    /// </summary>
    /// <remarks>
    /// Text is passed as <see cref="CsvCell"/>, which makes it harmless to a spreadsheet: a cell that starts with
    /// "=", "+", "-" or "@" would run as a formula when the file is opened (CSV injection), so it gets an apostrophe
    /// in front. Numbers are cells of their own and keep their minus sign.
    /// </remarks>
    public sealed class CsvBuilder
    {
        public const string ContentType = "text/csv; charset=utf-8";

        private static readonly UTF8Encoding _utf8WithBom = new(encoderShouldEmitUTF8Identifier: true);

        private readonly StringBuilder _text = new();

        public CsvBuilder AddRow(params IEnumerable<CsvCell> cells)
        {
            var first = true;

            foreach (var cell in cells)
            {
                if (!first)
                {
                    _text.Append(';');
                }

                _text.Append(Quote(cell.Value));
                first = false;
            }

            _text.Append("\r\n");

            return this;
        }

        public byte[] ToBytes()
        {
            var preamble = _utf8WithBom.GetPreamble();
            var content = _utf8WithBom.GetBytes(_text.ToString());

            return [.. preamble, .. content];
        }

        private static string Quote(string value)
        {
            return value.AsSpan().IndexOfAny(";\"\r\n") >= 0
                ? $"\"{value.Replace("\"", "\"\"")}\""
                : value;
        }
    }

    /// <summary>One cell: text made safe for a spreadsheet, or a number written the Polish way.</summary>
    public readonly record struct CsvCell
    {
        private static readonly NumberFormatInfo _polishNumbers = new()
        {
            NumberDecimalSeparator = ",",
            NegativeSign = "-"
        };

        private CsvCell(string value)
        {
            Value = value;
        }

        /// <summary>The cell as it goes into the file, before quoting.</summary>
        public string Value { get; }

        public static CsvCell Empty { get; } = new(string.Empty);

        /// <summary>Text, with an apostrophe in front when a spreadsheet would read it as a formula; null is empty.</summary>
        public static implicit operator CsvCell(string? text)
        {
            return new CsvCell(Defuse(text ?? string.Empty));
        }

        public static implicit operator CsvCell(int number)
        {
            return new CsvCell(number.ToString(CultureInfo.InvariantCulture));
        }

        /// <summary>A decimal comma, no thousands separator: "12,5".</summary>
        public static implicit operator CsvCell(decimal number)
        {
            return new CsvCell(number.ToString("0.############", _polishNumbers));
        }

        /// <summary>
        /// Excel and LibreOffice run a cell as a formula when it starts with "=", "+", "-" or "@", also after spaces,
        /// and a tab or line break in front can hide one. The apostrophe makes the cell plain text.
        /// </summary>
        public static string Defuse(string text)
        {
            if (text.Length == 0)
            {
                return text;
            }

            var startsDangerously = text[0] is '\t' or '\r' or '\n'
                || text.TrimStart() is ['=' or '+' or '-' or '@', ..];

            return startsDangerously ? "'" + text : text;
        }
    }
}
