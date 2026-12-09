using QuestClass.Core.Common.Api;
using QuestClass.Core.Features.Courses.CreateActivity;
using QuestClass.Core.Features.Courses.UpdateActivity;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Courses
{
    public sealed class ActivityValidatorTests
    {
        private static readonly DateTimeOffset _start = new(2026, 12, 16, 10, 0, 0, TimeSpan.Zero);

        private readonly CreateActivityValidator _create = new();
        private readonly UpdateActivityValidator _update = new();

        [Theory]
        [InlineData("page", null, null)]
        [InlineData("link", "https://example.com", null)]
        [InlineData("link", "http://example.com/a?b=c", null)]
        [InlineData("meeting", null, "2026-12-16T10:00:00Z")]
        [InlineData("meeting", "https://meet.example/room", "2026-12-16T10:00:00Z")]
        public void Create_WithValidFieldsOfTheKind_ShouldPass(string kind, string? url, string? startsAt)
        {
            var request = Create(kind) with { Url = url, StartsAt = startsAt is null ? null : DateTimeOffset.Parse(startsAt) };

            _create.Validate(request).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData("file", "A file activity is sent as multipart/form-data.")]
        [InlineData("assignment", "Kind must be page, link or meeting.")]
        [InlineData(null, "Kind must be page, link or meeting.")]
        public void Create_WithAKindNotSentAsJson_ShouldFailUnderKind(string? kind, string message)
        {
            var failure = _create.Validate(Create(kind)).Errors.ShouldHaveSingleItem();

            (failure.PropertyName, failure.ErrorMessage).ShouldBe(("Kind", message));
        }

        [Theory]
        [InlineData("")]
        [InlineData("  ")]
        [InlineData("example.com")]
        [InlineData("mailto:jan@example.com")]
        [InlineData("javascript:alert(1)")]
        public void Create_LinkWithoutAnHttpAddress_ShouldFailUnderUrl(string url)
        {
            _create.Validate(Create("link") with { Url = url }).Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("Url");
        }

        [Fact]
        public void Create_ShouldIgnoreTheFieldsOfOtherKinds()
        {
            var page = Create("page") with { Url = "not a url", Place = new string('p', 500) };

            _create.Validate(page).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Create_MeetingEndingBeforeItStarts_ShouldFailUnderEndsAt()
        {
            var meeting = Create("meeting") with { StartsAt = _start, EndsAt = _start.AddMinutes(-1) };

            _create.Validate(meeting).Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("EndsAt");
        }

        [Fact]
        public void Update_WithNothingSent_ShouldPass()
        {
            _update.Validate(Update()).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Update_ShouldCheckOnlyTheSentPropertiesUnderTheirOwnNames()
        {
            var request = Update() with
            {
                Title = new Optional<string?>(" "),
                Hidden = new Optional<bool?>(null),
                Url = new Optional<string?>("ftp://example.com"),
                SectionId = new Optional<Guid?>(null)
            };

            _update.Validate(request).Errors.Select(failure => failure.PropertyName)
                .ShouldBe(["Title", "Hidden", "Url", "SectionId"], ignoreOrder: true);
        }

        [Fact]
        public void Update_WithNullUrlOrSummary_ShouldPassBecauseNullClearsThem()
        {
            var request = Update() with { Url = new Optional<string?>(null), Summary = new Optional<string?>(null) };

            _update.Validate(request).IsValid.ShouldBeTrue();
        }

        private static CreateActivityRequest Create(string? kind)
        {
            return new CreateActivityRequest(kind, "Tytuł", null, null, null, null, null, null, null);
        }

        private static UpdateActivityRequest Update()
        {
            return new UpdateActivityRequest(default, default, default, default, default, default, default, default, default);
        }
    }
}
