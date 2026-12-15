from manage import apply
import unittest


class Rules(unittest.TestCase):
    def test_changes(self):
        req = dict(id="example", movie="沙丘3", cinema=40320, revision="r", action="add")
        items = apply([],req,"r")
        self.assertNotIn("hall", items[0])
        with self.assertRaises(ValueError):
            apply(items,dict(req,id="other"),"r")
        with self.assertRaises(ValueError):
            apply(items,dict(req,action="delete"),"new")
        changed = apply(items,dict(req,action="edit",hall="6号"),"r")
        self.assertEqual(changed[0]["hall"],"6号")
        self.assertEqual(apply(changed,dict(req,action="delete"),"r"),[])

