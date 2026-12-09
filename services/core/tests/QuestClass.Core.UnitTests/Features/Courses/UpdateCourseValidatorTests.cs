using QuestClass.Core.Features.Courses.UpdateCourse;
using Shouldly;

namespace QuestClass.Core.UnitTests.Features.Courses
{
    public sealed class UpdateCourseValidatorTests
    {
        private static readonly DateOnly _termStart = new(2026, 10, 1);
        private static readonly DateOnly _termEnd = new(2027, 1, 31);

        private readonly UpdateCourseValidator _validator = new();

        [Fact]
        public void Validate_WithEverythingEmpty_ShouldPass()
        {
            _validator.Validate(new UpdateCourseRequest("", "", null, null, [])).IsValid.ShouldBeTrue();
        }

        [Fact]
        public void Validate_WithBreaksInsideTheTerm_ShouldPass()
        {
            var request = new UpdateCourseRequest(
                "Opis", "ALG", _termStart, _termEnd,
                [new CourseBreakRequest(_termStart, _termStart, "Pierwszy dzień"), new CourseBreakRequest(_termEnd, _termEnd, "")]);

            _validator.Validate(request).IsValid.ShouldBeTrue();
        }

        [Theory]
        [InlineData(true, false)]
        [InlineData(false, true)]
        public void Validate_WithOnlyOneTermDate_ShouldFailUnderTerm(bool start, bool end)
        {
            var request = new UpdateCourseRequest("", "", start ? _termStart : null, end ? _termEnd : null, []);

            Single(request).ShouldBe(("Term", "Set both dates of the term or none."));
        }

        [Fact]
        public void Validate_WhenTheTermEndsBeforeItStarts_ShouldFailUnderTerm()
        {
            Single(new UpdateCourseRequest("", "", _termEnd, _termStart, [])).Property.ShouldBe("Term");
        }

        [Theory]
        [MemberData(nameof(InvalidBreaks))]
        public void Validate_WithAnInvalidBreak_ShouldFailUnderBreaks(UpdateCourseRequest request, string message)
        {
            Single(request).ShouldBe(("Breaks", message));
        }

        public static TheoryData<UpdateCourseRequest, string> InvalidBreaks()
        {
            var inside = new CourseBreakRequest(new DateOnly(2026, 12, 22), new DateOnly(2027, 1, 6), "Ferie");

            return new TheoryData<UpdateCourseRequest, string>
            {
                { new UpdateCourseRequest("", "", null, null, null), "Send the breaks ([] for none)." },
                { new UpdateCourseRequest("", "", null, null, [inside]), "Breaks need the dates of the term." },
                {
                    new UpdateCourseRequest("", "", _termStart, _termEnd, Enumerable.Repeat(inside, 11).ToList()),
                    "A course can have at most 10 breaks."
                },
                {
                    new UpdateCourseRequest("", "", _termStart, _termEnd, [inside with { EndsOn = null }]),
                    "Break 1: set both dates."
                },
                {
                    new UpdateCourseRequest("", "", _termStart, _termEnd, [inside, inside with { EndsOn = new DateOnly(2026, 12, 1) }]),
                    "Break 2 cannot end before it starts."
                },
                {
                    new UpdateCourseRequest("", "", _termStart, _termEnd, [inside with { StartsOn = _termStart.AddDays(-1) }]),
                    "Break 1 must lie inside the term."
                },
                {
                    new UpdateCourseRequest("", "", _termStart, _termEnd, [inside with { Label = new string('x', 61) }]),
                    "Break 1: the name must not exceed 60 characters."
                }
            };
        }

        [Fact]
        public void Validate_ShouldMeasureTrimmedTextAndRequireBothTextFields()
        {
            _validator.Validate(new UpdateCourseRequest($"  {new string('a', 4000)}  ", " K ", null, null, [])).IsValid.ShouldBeTrue();
            Single(new UpdateCourseRequest(new string('a', 4001), "", null, null, [])).Property.ShouldBe("About");
            Single(new UpdateCourseRequest("", new string('k', 41), null, null, [])).Property.ShouldBe("Code");
            Single(new UpdateCourseRequest(null, "", null, null, [])).Property.ShouldBe("About");
        }

        private (string Property, string Message) Single(UpdateCourseRequest request)
        {
            var failure = _validator.Validate(request).Errors.ShouldHaveSingleItem();

            return (failure.PropertyName, failure.ErrorMessage);
        }
    }
}
