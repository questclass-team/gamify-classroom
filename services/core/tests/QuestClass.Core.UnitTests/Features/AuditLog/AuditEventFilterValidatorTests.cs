using QuestClass.Core.Features.AuditLog.List;
using QuestClass.Core.Features.AuditLog.Shared;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.AuditLog
{
    public sealed class AuditEventFilterValidatorTests
    {
        private readonly ListAuditEventsValidator _validator = new();

        [Fact]
        public void Validate_WhenNothingIsGiven_ShouldPass()
        {
            _validator.Validate(new ListAuditEventsRequest()).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData("login_failed")]
        [InlineData("role_changed,group_archived")]
        [InlineData(" role_changed , role_changed ")]
        public void Validate_WhenTypesAreKnown_ShouldPass(string type)
        {
            _validator.Validate(new ListAuditEventsRequest { Type = type }).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData("logowanie")]
        [InlineData("role_changed,unknown")]
        [InlineData(",,")]
        [InlineData("ROLE_CHANGED")]
        public void Validate_WhenATypeIsUnknown_ShouldFailOnType(string type)
        {
            var error = _validator.Validate(new ListAuditEventsRequest { Type = type }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("Type");
        }

        [Fact]
        public void Validate_WhenActorIsLongerThanALogin_ShouldFailOnActor()
        {
            var error = _validator.Validate(new ListAuditEventsRequest { Actor = new string('a', 65) }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("Actor");
        }

        [Theory]
        [InlineData("wczoraj")]
        [InlineData("2026-13-01T00:00:00Z")]
        public void Validate_WhenFromIsNotADate_ShouldFailOnFrom(string from)
        {
            var error = _validator.Validate(new ListAuditEventsRequest { From = from }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("From");
            error.ErrorMessage.ShouldBe("From must be an ISO 8601 date and time.");
        }

        [Theory]
        [InlineData("2026-12-01T00:00:00Z", "2026-12-01T00:00:00Z")]
        [InlineData("2026-12-02T00:00:00Z", "2026-12-01T00:00:00Z")]
        [InlineData("2026-12-01T01:00:00+01:00", "2026-12-01T00:00:00Z")]
        public void Validate_WhenToIsNotLaterThanFrom_ShouldFailOnTo(string from, string to)
        {
            var error = _validator.Validate(new ListAuditEventsRequest { From = from, To = to }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("To");
            error.ErrorMessage.ShouldBe("To must be later than From.");
        }

        [Theory]
        [InlineData("0")]
        [InlineData("-1")]
        [InlineData("1.5")]
        [InlineData("pierwsza")]
        [InlineData("99999999999")]
        public void Validate_WhenPageIsNotAWholeNumberFromOne_ShouldFailOnPage(string page)
        {
            var error = _validator.Validate(new ListAuditEventsRequest { Page = page }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("Page");
        }

        [Theory]
        [InlineData("0")]
        [InlineData("201")]
        public void Validate_WhenPageSizeIsOutOfRange_ShouldFailOnPageSize(string pageSize)
        {
            var error = _validator.Validate(new ListAuditEventsRequest { PageSize = pageSize }).Errors.ShouldHaveSingleItem();
            error.PropertyName.ShouldBe("PageSize");
            error.ErrorMessage.ShouldBe("PageSize must be from 1 to 200.");
        }

        [Fact]
        public void ToFilter_ShouldNormalizeTheActorAndReadTimesAsUtc()
        {
            var filter = AuditEventFilterRules.ToFilter(new ListAuditEventsRequest
            {
                Type = "role_changed, group_archived",
                Actor = " Admin ",
                From = "2026-12-01T10:00:00+01:00",
                To = "2026-12-02"
            });

            filter.Types.ShouldBe(["role_changed", "group_archived"]);
            filter.ActorLogin.ShouldBe("admin");
            filter.From.ShouldBe(new DateTimeOffset(2026, 12, 1, 9, 0, 0, TimeSpan.Zero));
            filter.To.ShouldBe(new DateTimeOffset(2026, 12, 2, 0, 0, 0, TimeSpan.Zero));
            filter.From!.Value.Offset.ShouldBe(TimeSpan.Zero);
        }
    }
}
