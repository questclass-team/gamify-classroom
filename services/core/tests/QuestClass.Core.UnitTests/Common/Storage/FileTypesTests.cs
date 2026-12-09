using System.Text;
using QuestClass.Core.Common.Storage;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Storage
{
    public sealed class FileTypesTests
    {
        private static readonly byte[] _png = [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 13];
        private static readonly byte[] _jpeg = [0xFF, 0xD8, 0xFF, 0xE0, 0, 16, 0x4A, 0x46];
        private static readonly byte[] _webp = [.. "RIFF"u8, 0x24, 0, 0, 0, .. "WEBPVP8 "u8];
        private static readonly byte[] _zip = [.. "PK"u8, 3, 4, 20, 0, 0, 0];
        private static readonly byte[] _ole = [0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1, 0, 0];

        [Theory]
        [InlineData("Sylabus.PDF", "pdf")]
        [InlineData("archiwum.tar.zip", "zip")]
        [InlineData("README", "")]
        [InlineData(".gitignore", "")]
        [InlineData("kropka.", "")]
        public void ExtensionOf_ShouldReturnTheLowerCaseLastExtension(string name, string expected)
        {
            FileTypes.ExtensionOf(name).ShouldBe(expected);
        }

        public static TheoryData<string, byte[]> MatchingFiles()
        {
            return new TheoryData<string, byte[]>
            {
                { "pdf", "%PDF-1.7\n"u8.ToArray() },
                { "png", _png },
                { "jpg", _jpeg },
                { "jpeg", _jpeg },
                { "webp", _webp },
                { "docx", _zip },
                { "xlsx", _zip },
                { "pptx", _zip },
                { "odt", _zip },
                { "zip", "PK\u0005\u0006"u8.ToArray() },
                { "doc", _ole },
                { "xls", _ole },
                { "ppt", _ole },
                { "txt", Encoding.UTF8.GetBytes("Zażółć gęślą jaźń") },
                { "csv", "a;b\n1;2"u8.ToArray() }
            };
        }

        [Theory]
        [MemberData(nameof(MatchingFiles))]
        public void ContentMatches_ShouldAcceptTheRealSignatureOfEachType(string extension, byte[] header)
        {
            FileTypes.ContentMatches(extension, header).ShouldBeTrue();
            FileTypes.ActivityExtensions.ShouldContainKey(extension);
        }

        public static TheoryData<string, byte[]> MismatchedFiles()
        {
            return new TheoryData<string, byte[]>
            {
                { "pdf", "<!DOCTYPE html>"u8.ToArray() },
                { "pdf", [] },
                { "png", _jpeg },
                { "jpg", _png },
                { "webp", [.. "RIFF"u8, 0, 0, 0, 0, .. "WAVE"u8] },
                { "docx", "%PDF-1.4"u8.ToArray() },
                { "doc", _zip },
                { "txt", [0x7F, 0x45, 0x4C, 0x46, 0x00] },
                { "exe", "MZ"u8.ToArray() },
                { "html", "<html>"u8.ToArray() },
                { "svg", "<svg>"u8.ToArray() }
            };
        }

        [Theory]
        [MemberData(nameof(MismatchedFiles))]
        public void ContentMatches_ShouldRefuseOtherContentAndUnknownTypes(string extension, byte[] header)
        {
            FileTypes.ContentMatches(extension, header).ShouldBeFalse();
        }

        [Fact]
        public void DetectBannerImage_ShouldRecogniseOnlyPngJpegAndWebp()
        {
            FileTypes.DetectBannerImage(_png).ShouldBe("png");
            FileTypes.DetectBannerImage(_jpeg).ShouldBe("jpg");
            FileTypes.DetectBannerImage(_webp).ShouldBe("webp");
            FileTypes.DetectBannerImage("GIF89a"u8).ShouldBeNull();
            FileTypes.DetectBannerImage("<svg xmlns=\"http://www.w3.org/2000/svg\"/>"u8).ShouldBeNull();
            FileTypes.DetectBannerImage([]).ShouldBeNull();
        }
    }
}
