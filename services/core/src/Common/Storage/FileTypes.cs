namespace QuestClass.Core.Common.Storage
{
    /// <summary>
    /// What the service accepts, decided by the file's first bytes and never by the type the client sends: an HTML page
    /// renamed to <c>.pdf</c> or sent as <c>image/png</c> is refused.
    /// </summary>
    public static class FileTypes
    {
        /// <summary>Bytes read to recognise a file.</summary>
        public const int HeaderLength = 16;

        /// <summary>File activities: documents, sheets, slides, text, archives and images, with the type they are served as.</summary>
        public static IReadOnlyDictionary<string, string> ActivityExtensions { get; } = new Dictionary<string, string>
        {
            ["pdf"] = "application/pdf",
            ["doc"] = "application/msword",
            ["docx"] = "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            ["ppt"] = "application/vnd.ms-powerpoint",
            ["pptx"] = "application/vnd.openxmlformats-officedocument.presentationml.presentation",
            ["xls"] = "application/vnd.ms-excel",
            ["xlsx"] = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ["odt"] = "application/vnd.oasis.opendocument.text",
            ["ods"] = "application/vnd.oasis.opendocument.spreadsheet",
            ["odp"] = "application/vnd.oasis.opendocument.presentation",
            ["txt"] = "text/plain",
            ["csv"] = "text/csv",
            ["zip"] = "application/zip",
            ["png"] = "image/png",
            ["jpg"] = "image/jpeg",
            ["jpeg"] = "image/jpeg",
            ["webp"] = "image/webp"
        };

        /// <summary>Lower-case extension of a file name without the dot; "" when there is none.</summary>
        public static string ExtensionOf(string fileName)
        {
            var dot = fileName.LastIndexOf('.');

            return dot <= 0 || dot == fileName.Length - 1 ? string.Empty : fileName[(dot + 1)..].ToLowerInvariant();
        }

        /// <summary>True when the first bytes fit the extension.</summary>
        public static bool ContentMatches(string extension, ReadOnlySpan<byte> header)
        {
            return extension switch
            {
                "pdf" => header.StartsWith("%PDF-"u8),
                "png" => IsPng(header),
                "jpg" or "jpeg" => IsJpeg(header),
                "webp" => IsWebp(header),
                // Office Open XML, OpenDocument and ZIP are all ZIP archives (also an empty one).
                "docx" or "xlsx" or "pptx" or "odt" or "ods" or "odp" or "zip" =>
                    header.StartsWith("PK\u0003\u0004"u8) || header.StartsWith("PK\u0005\u0006"u8),
                // The old Office formats are OLE compound files.
                "doc" or "xls" or "ppt" => header.StartsWith(new byte[] { 0xD0, 0xCF, 0x11, 0xE0, 0xA1, 0xB1, 0x1A, 0xE1 }),
                // Text has no NUL bytes; binary files nearly always have some at the start.
                "txt" or "csv" => !header.Contains((byte)0),
                _ => false
            };
        }

        /// <summary>The image type of a banner from its first bytes, or null for anything but PNG, JPEG and WebP.</summary>
        public static string? DetectBannerImage(ReadOnlySpan<byte> header)
        {
            if (IsPng(header))
            {
                return "png";
            }

            if (IsJpeg(header))
            {
                return "jpg";
            }

            return IsWebp(header) ? "webp" : null;
        }

        public static string ImageContentType(string extension)
        {
            return extension switch
            {
                "png" => "image/png",
                "webp" => "image/webp",
                _ => "image/jpeg"
            };
        }

        /// <summary>Reads up to <see cref="HeaderLength"/> bytes from the start of the stream.</summary>
        public static async Task<byte[]> ReadHeaderAsync(Stream stream, CancellationToken cancellationToken = default)
        {
            var buffer = new byte[HeaderLength];
            var read = await stream.ReadAtLeastAsync(buffer, HeaderLength, throwOnEndOfStream: false, cancellationToken);

            return buffer[..read];
        }

        private static bool IsPng(ReadOnlySpan<byte> header)
        {
            return header.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A });
        }

        private static bool IsJpeg(ReadOnlySpan<byte> header)
        {
            return header.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF });
        }

        private static bool IsWebp(ReadOnlySpan<byte> header)
        {
            return header.Length >= 12 && header.StartsWith("RIFF"u8) && header[8..12].SequenceEqual("WEBP"u8);
        }
    }
}
