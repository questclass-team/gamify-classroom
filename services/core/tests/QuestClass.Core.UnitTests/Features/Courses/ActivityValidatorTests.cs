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
        [InlineData("quiz", null, null)]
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
        [InlineData("survey", "Kind must be page, link, meeting, assignment or quiz.")]
        [InlineData(null, "Kind must be page, link, meeting, assignment or quiz.")]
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
        public void Create_AssignmentWithDeadlineAndPoints_ShouldPass()
        {
            var assignment = Create("assignment") with { DueAt = _start, MaxPoints = 1000 };

            _create.Validate(assignment).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(null)]
        [InlineData(0.0)]
        [InlineData(1001.0)]
        [InlineData(2.5)]
        [InlineData(-3.0)]
        public void Create_AssignmentWithoutWholePointsFrom1To1000_ShouldFailUnderMaxPoints(double? maxPoints)
        {
            var assignment = Create("assignment") with { DueAt = _start, MaxPoints = (decimal?)maxPoints };

            var failure = _create.Validate(assignment).Errors.ShouldHaveSingleItem();

            (failure.PropertyName, failure.ErrorMessage)
                .ShouldBe(("MaxPoints", "Max points must be a whole number from 1 to 1000."));
        }

        [Fact]
        public void Create_AssignmentWithoutADeadline_ShouldFailUnderDueAt()
        {
            var assignment = Create("assignment") with { MaxPoints = 10 };

            _create.Validate(assignment).Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("DueAt");
        }

        [Fact]
        public void Create_PageWithAssignmentFields_ShouldIgnoreThem()
        {
            var page = Create("page") with { MaxPoints = 0 };

            _create.Validate(page).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(0)]
        [InlineData(1001)]
        [InlineData(7.5)]
        public void Update_MaxPointsNotWholeFrom1To1000_ShouldFailUnderMaxPoints(double maxPoints)
        {
            var request = Update() with { MaxPoints = new Optional<decimal?>((decimal)maxPoints) };

            _update.Validate(request).Errors.ShouldHaveSingleItem().PropertyName.ShouldBe("MaxPoints");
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
            return new CreateActivityRequest(kind, "Tytuł", null, null, null, null, null, null, null, null, null, null);
        }

        private static UpdateActivityRequest Update()
        {
            return new UpdateActivityRequest(
                default,
                default,
                default,
                default,
                default,
                default,
                default,
                default,
                default,
                default,
                default,
                default);
        }
    }
}
