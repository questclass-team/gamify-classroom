using System.Text;
using QuestClass.Core.Common.Csv;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Csv
{
    public sealed class CsvBuilderTests
    {
        [Fact]
        public void ToBytes_ShouldWriteUtf8WithBomSemicolonsAndCrlf()
        {
            var bytes = new CsvBuilder()
                .AddRow("Data", "Kto")
                .AddRow("2026-12-21", "Paweł Żółć")
                .ToBytes();

            bytes[..3].ShouldBe(new byte[] { 0xEF, 0xBB, 0xBF });
            Encoding.UTF8.GetString(bytes[3..]).ShouldBe("Data;Kto\r\n2026-12-21;Paweł Żółć\r\n");
        }

        [Theory]
        [InlineData("a;b", "\"a;b\"")]
        [InlineData("powiedział \"tak\"", "\"powiedział \"\"tak\"\"\"")]
        [InlineData("dwie\nlinie", "\"dwie\nlinie\"")]
        [InlineData("zwykły tekst", "zwykły tekst")]
        public void AddRow_ShouldQuoteACellOnlyWhenItNeedsIt(string text, string expected)
        {
            Row(text).ShouldBe(expected);
        }

        [Theory]
        [InlineData("=HYPERLINK(\"http://zly.example\")", "\"'=HYPERLINK(\"\"http://zly.example\"\")\"")]
        [InlineData("+48 600", "'+48 600")]
        [InlineData("-2+3", "'-2+3")]
        [InlineData("@SUM(A1)", "'@SUM(A1)")]
        [InlineData("  =1+1", "'  =1+1")]
        [InlineData("\t=1+1", "'\t=1+1")]
        [InlineData("a=1", "a=1")]
        public void AddRow_ShouldDefuseTextASpreadsheetWouldRunAsAFormula(string text, string expected)
        {
            Row(text).ShouldBe(expected);
        }

        [Fact]
        public void AddRow_ShouldWriteNumbersAsNumbers()
        {
            Encoding.UTF8.GetString(new CsvBuilder().AddRow(-5, 12.5m, 7m, (string?)null).ToBytes()[3..])
                .ShouldBe("-5;12,5;7;\r\n");
        }

        private static string Row(string text)
        {
            return Encoding.UTF8.GetString(new CsvBuilder().AddRow(text).ToBytes()[3..]).TrimEnd('\r', '\n');
        }
    }
}
