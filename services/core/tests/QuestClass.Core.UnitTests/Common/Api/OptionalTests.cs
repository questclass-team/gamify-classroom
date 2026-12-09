using System.Text.Json;
using QuestClass.Core.Common.Api;
using Shouldly;

namespace QuestClass.Core.UnitTests.Common.Api
{
    public sealed class OptionalTests
    {
        private static readonly JsonSerializerOptions _webOptions = new(JsonSerializerDefaults.Web);

        [Fact]
        public void Deserialize_ShouldTellAMissingPropertyFromNullAndFromAValue()
        {
            var missing = Read("""{ }""");
            var cleared = Read("""{ "url": null }""");
            var set = Read("""{ "url": "https://example.com" }""");

            (missing.Url.IsSet, missing.Url.Value).ShouldBe((false, null));
            (cleared.Url.IsSet, cleared.Url.Value).ShouldBe((true, null));
            (set.Url.IsSet, set.Url.Value).ShouldBe((true, "https://example.com"));
        }

        [Fact]
        public void Deserialize_ShouldReadValueTypesAndNull()
        {
            var request = Read("""{ "endsAt": null, "hidden": true }""");

            (request.EndsAt.IsSet, request.EndsAt.Value).ShouldBe((true, null));
            (request.Hidden.IsSet, request.Hidden.Value).ShouldBe((true, true));
        }

        [Fact]
        public void Deserialize_WithAWrongJsonType_ShouldFailLikeAnyOtherProperty()
        {
            Should.Throw<JsonException>(() => Read("""{ "hidden": "yes" }"""));
        }

        private static Patch Read(string json)
        {
            return JsonSerializer.Deserialize<Patch>(json, _webOptions)!;
        }

        private sealed record Patch(Optional<string?> Url, Optional<DateTimeOffset?> EndsAt, Optional<bool?> Hidden);
    }
}
